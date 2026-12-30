const { getMangaViewerHash } = require("./getMangaViewerHash.js");
const Canvas = require("@napi-rs/canvas");
const { parseStringPromise } = require("xml2js");
const fs = require("fs");
const { getUserId } = require("./getUserId.js");

const uwt = "";
let userId = "";

const id = "";
const idSerie = "";

const path = "./series";

const numberFormat = new Intl.NumberFormat("fr-FR", {
  minimumIntegerDigits: 2,
});
const f = numberFormat.format;
const formatDate = (date) => date.slice(1, 11);

const main = async (id) => {
  let episode = id;

  if (!episode) {
    // prend le dernier chap à date si aucun défini dans 'id'
    const rssText = await fetch(
      `https://mgpk-cdn.magazinepocket.com/static/rss/${idSerie}/feed.xml`,
    ).then((res) => res.text());
    const rss = await parseStringPromise(rssText);
    const mangaInfos = rss.rss.channel[0].item
      .map((item) => ({
        link: item.link[0],
        date: formatDate(JSON.stringify(new Date(item.pubDate))),
        episode: item.link[0].split("/").pop(),
      }))
      .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

    episode = mangaInfos[0]?.episode;
    console.log("Téléchargement du dernier chapitre...");
    if (!episode) {
      console.error("Aucun chapitre n'est disponible.");
    }
  }

  if (!fs.existsSync(path)) fs.mkdirSync(path);

  const param = {
    episode_id: episode,
  };
  const mangaHash = getMangaViewerHash(param);

  if (!userId) {
    userId = await getUserId(uwt);
    console.warn(
      "Vous pouvez accélérer le téléchargement en remplaçant la variable 'userId' par",
      userId,
      "dans 'psms.js'.",
    );
  }

  const json = await fetch(
    `https://se-api.pocket.shonenmagazine.com/web/episode/viewer?episode_id=${episode}`,
    {
      headers: {
        Cookie: `uwt=${uwt}`,
        "x-manga-hash": mangaHash,
        "x-manga-platform": 3,
        "x-manga-client-id": userId, // user id
        "x-manga-is-crawler": false,
      },
    },
  ).then((res) => res.json());

  // on récupère les id nécessaires au unscramble
  const titleId = Number(json.title_id);
  const episodeId = Number(json.episode_id);
  const seed = json.scramble_seed;

  const pages = json.page_list;
  if (!fs.existsSync("./series")) fs.mkdirSync("./series");
  const pathVolume = `./series/${titleId}`;
  if (!fs.existsSync(pathVolume)) fs.mkdirSync(pathVolume);
  const folder = `${pathVolume}/${episodeId}`;
  if (fs.existsSync(folder)) return console.log(`Chapitre déjà téléchargé.`);
  fs.mkdirSync(folder);
  const download = downloader(folder, titleId, episodeId, seed);
  await Promise.all(pages.map(download));
  console.log(`Chapitre téléchargé dans ${folder}.`);
};

const getUnscrambledCoords = (titleId, episodeId, baseSeed) => {
  const alphabet = titleId % 2 === 0 ? "svdk0m7acl" : "q6jtf2xnog";
  let seedStr = "";

  for (const c of baseSeed) {
    const index = alphabet.indexOf(c);
    if (index === -1) {
      throw new Error("seed invalide");
    }
    seedStr += index;
  }

  let seed = Number(seedStr);
  seed ^= titleId + episodeId;

  const seed32 = new Uint32Array(1);
  seed32[0] = seed;
  const pairs = [];

  for (let i = 0; i < 16; i++) {
    seed32[0] ^= seed32[0] << 13;
    seed32[0] ^= seed32[0] >>> 17;
    seed32[0] ^= seed32[0] << 5;
    pairs.push([seed32[0], i]);
  }

  pairs.sort((a, b) => a[0] - b[0]);
  const sortedVal = pairs.map((e) => e[1]);

  return sortedVal.map((e, i) => ({
    source: {
      x: e % 4,
      y: Math.floor(e / 4),
    },
    dest: {
      x: i % 4,
      y: Math.floor(i / 4),
    },
  }));
};

const downloader = (folder, titleId, episodeId, scrambleSeed) => {
  return async (value, index) => {
    const image = await unscrap(value, titleId, episodeId, scrambleSeed);
    fs.writeFileSync(`${folder}/${f(index + 1)}.jpg`, image);
  };
};

const unscrap = async (url, titleId, episodeId, scrambleSeed) => {
  const image = await Canvas.loadImage(url);
  const height = image.height;
  const width = image.width;
  const final = new Canvas.Canvas(width, height);
  const context = final.getContext("2d");

  context.drawImage(image, 0, 0);

  const getTileDimension = (size) => Math.floor(size / 32) * 8;
  const tileWidth = getTileDimension(width);
  const tileHeight = getTileDimension(height);
  context.clearRect(0, 0, tileWidth * 4, tileHeight * 4);

  const coords = getUnscrambledCoords(titleId, episodeId, scrambleSeed);

  for (const c of coords) {
    context.drawImage(
      image,
      c.source.x * tileWidth,
      c.source.y * tileHeight,
      tileWidth,
      tileHeight,
      c.dest.x * tileWidth,
      c.dest.y * tileHeight,
      tileWidth,
      tileHeight,
    );
  }

  return await final.encode("jpeg");
};

main(id);
