import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

interface FavoritesValue {
    favoriteIds: string[];
    toggleFavorite: (id: string) => void;
    isFavorite: (id: string) => boolean;
}

const FavoritesContext = createContext<FavoritesValue>({ favoriteIds: [], toggleFavorite: () => undefined, isFavorite: () => false });

export function FavoritesProvider({ children }: { children: ReactNode }) {
    const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
    const toggleFavorite = useCallback((id: string) => {
        setFavoriteIds(current => {
            const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id];
            return next;
        });
    }, []);
    const value = useMemo(() => ({ favoriteIds, toggleFavorite, isFavorite: (id: string) => favoriteIds.includes(id) }), [favoriteIds, toggleFavorite]);
    return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesValue { return useContext(FavoritesContext); }
