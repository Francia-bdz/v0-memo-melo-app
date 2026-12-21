export const SONG_SORT_OPTIONS = [
  { value: "recent", label: "Dernière modification", column: "updated_at", ascending: false },
  { value: "oldest", label: "Modifié il y a longtemps", column: "updated_at", ascending: true },
  { value: "title-asc", label: "Titre (A → Z)", column: "title", ascending: true },
  { value: "title-desc", label: "Titre (Z → A)", column: "title", ascending: false },
  { value: "artist-asc", label: "Artiste (A → Z)", column: "artist", ascending: true },
  { value: "created-desc", label: "Ajouté récemment", column: "created_at", ascending: false },
] as const;

export type SongSortValue = (typeof SONG_SORT_OPTIONS)[number]["value"];

export const DEFAULT_SONG_SORT: SongSortValue = "recent";

export function resolveSongSort(value?: string) {
  return (
    SONG_SORT_OPTIONS.find((option) => option.value === value) ??
    SONG_SORT_OPTIONS.find((option) => option.value === DEFAULT_SONG_SORT)!
  );
}

export function buildDashboardHref(page: number, sort: SongSortValue) {
  const params = new URLSearchParams();
  if (page > 1) params.set("page", String(page));
  if (sort !== DEFAULT_SONG_SORT) params.set("sort", sort);
  const query = params.toString();
  return query ? `/dashboard?${query}` : "/dashboard";
}
