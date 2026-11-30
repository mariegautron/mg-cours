/**
 * Résultats Supabase : le client ne lève jamais d'erreur, il la range dans `error`. Ces aides
 * évitent de l'ignorer sans le voir.
 */

interface Result {
  error: { message: string } | null;
}

/**
 * Rend le résultat tel quel, ou lève l'erreur (journalisée par le serveur, puis affichée par la
 * page d'erreur) : `const { data } = orThrow(await …)`. Dans une action qui a un message à
 * l'écran, renvoyer plutôt `failure()`.
 */
export function orThrow<R extends Result>(result: R): R {
  if (result.error) throw new Error(result.error.message, { cause: result.error });
  return result;
}

/**
 * Étape secondaire (nettoyage, retour en arrière, date d'envoi) : un échec ne change pas la suite,
 * mais laisse une trace dans les journaux.
 */
export function logFailure(what: string, result: Result): void {
  if (result.error) console.error(what, result.error);
}
