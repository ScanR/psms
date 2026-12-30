import { extractFromHtml } from "nuxt-data-parser";

// récupère l'id du compte nécessaire pour les requêtes manga
// si qqn trouve une api qui retourne l'id du compte
// pour éviter d'utiliser un module pour une seule requête
// svp pitié

export async function getUserId(uwt) {
  const html = await fetch(`https://pocket.shonenmagazine.com/my/purchased`, {
    headers: {
      Cookie: `uwt=${uwt}`,
    },
  }).then((res) => res.text());

  const id = extractFromHtml(html).getPiniaStore(["account"]).account.user_id;

  return id;
}
