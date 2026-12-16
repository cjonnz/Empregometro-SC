import { useState, useEffect, useMemo } from "react";
import { fetchUserVotesForCollection } from "../lib/firebase";

type VoteCollection = "reviews" | "salaries" | "interviews";
type VoteValue = "helpful" | "unhelpful";

/**
 * Hook compartilhado para buscar votos prévios do usuário autenticado
 * em uma coleção do Firestore sem duplicar efeitos entre páginas.
 */
export function useUserVotes(
  collectionName: VoteCollection,
  itemIds: string[],
  userId?: string
): {
  votes: Record<string, VoteValue>;
  setVotes: React.Dispatch<React.SetStateAction<Record<string, VoteValue>>>;
} {
  const [votes, setVotes] = useState<Record<string, VoteValue>>({});
  const idsKey = useMemo(() => itemIds.join("|"), [itemIds]);

  useEffect(() => {
    let active = true;
    if (!userId || itemIds.length === 0) {
      setVotes({});
      return;
    }

    fetchUserVotesForCollection(collectionName, itemIds, userId)
      .then((res) => {
        if (active) setVotes(res);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [collectionName, idsKey, userId]);

  return { votes, setVotes };
}
