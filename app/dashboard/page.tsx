import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { SongList } from "@/components/song-list";
import { SongSortSelect } from "@/components/song-sort-select";
import { DashboardMenu } from "@/components/dashboard-menu";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildDashboardHref, resolveSongSort } from "@/lib/song-sort";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; sort?: string }>;
}) {
  const supabase = await createClient();
  const { page, sort: sortParam } = await searchParams;
  const sort = resolveSongSort(sortParam);

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    redirect("/auth/login");
  }

  // Pagination settings
  const itemsPerPage = 9;

  // Get total count for pagination
  const { count } = await supabase
    .from("songs")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id);

  const totalPages = Math.ceil((count || 0) / itemsPerPage);
  const requestedPage = Math.floor(Number(page)) || 1;
  const currentPage = Math.min(Math.max(requestedPage, 1), Math.max(totalPages, 1));
  const offset = (currentPage - 1) * itemsPerPage;

  const { data: songs } = await supabase
    .from("songs")
    .select("*")
    .eq("user_id", user.id)
    .order(sort.column, { ascending: sort.ascending })
    .order("id", { ascending: true })
    .range(offset, offset + itemsPerPage - 1);

  // Get evaluations for the songs to calculate average scores
  const songIds = (songs || []).map((s) => s.id);
  const { data: evaluations } = await supabase
    .from("evaluations")
    .select("song_id, instrument_element_id, level, evaluated_at")
    .in("song_id", songIds.length > 0 ? songIds : ["no-songs"]);

  // Calculate latest evaluation per song/element and then average score per song
  const songScores: Record<string, number> = {};
  if (evaluations && evaluations.length > 0) {
    // Get latest evaluation for each song/element combination
    const latestEvalMap = new Map<string, { song_id: string; level: number; evaluated_at: string }>();
    evaluations.forEach((ev) => {
      const key = `${ev.song_id}|${ev.instrument_element_id}`;
      const existing = latestEvalMap.get(key);
      if (!existing || new Date(ev.evaluated_at) > new Date(existing.evaluated_at)) {
        latestEvalMap.set(key, { song_id: ev.song_id, level: ev.level, evaluated_at: ev.evaluated_at });
      }
    });

    // Calculate average per song
    const songLevels: Record<string, number[]> = {};
    latestEvalMap.forEach((value) => {
      if (!songLevels[value.song_id]) songLevels[value.song_id] = [];
      songLevels[value.song_id].push(value.level);
    });

    Object.entries(songLevels).forEach(([songId, levels]) => {
      songScores[songId] = levels.reduce((sum, l) => sum + l, 0) / levels.length;
    });
  }


  return (
    <div className="min-h-screen bg-primary p-2 sm:p-3 md:p-4">
      <div className="min-h-[calc(100vh-16px)] sm:min-h-[calc(100vh-24px)] md:min-h-[calc(100vh-32px)] bg-background px-6 sm:px-12 md:px-16 lg:px-20 py-10 sm:py-14 md:py-16">
        {/* Header */}
        <div className="flex items-start justify-between mb-6">
          <div>
            <h1 className="font-caprasimo text-4xl max-w-3xs sm:text-5xl sm:max-w-2xl text-foreground leading-tight ">
              Mon repertoire
            </h1>
            <p className="font-sans text-lg sm:text-xl md:text-2xl font-medium text-foreground">
              Tous tes morceaux. Meme les chaotiques.
            </p>
          </div>

          <DashboardMenu />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <Button
            asChild
            size="lg"
            className="font-bold text-lg uppercase px-6 sm:px-8 py-3 sm:py-4 h-auto"
          >
            <Link href="/dashboard/songs/new">
              <span>{"Ajouter une melodie"}</span>
              <Plus className="h-5 w-5" strokeWidth={3} />
            </Link>
          </Button>

          <SongSortSelect value={sort.value} />
        </div>

        {/* Song list */}
        <SongList songs={songs || []} songScores={songScores} />

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-4 mt-10">
            <Link
              href={
                currentPage > 1
                  ? buildDashboardHref(currentPage - 1, sort.value)
                  : "#"
              }
              className={`text-[#000000] ${currentPage <= 1 ? "opacity-30 pointer-events-none" : ""}`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M10 12L6 8L10 4"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Link>

            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum: number;
              if (totalPages <= 5) {
                pageNum = i + 1;
              } else if (currentPage <= 3) {
                pageNum = i + 1;
              } else if (currentPage >= totalPages - 2) {
                pageNum = totalPages - 4 + i;
              } else {
                pageNum = currentPage - 2 + i;
              }

              return (
                <Link
                  key={pageNum}
                  href={buildDashboardHref(pageNum, sort.value)}
                  className={`font-sans text-2xl tracking-tight ${
                    pageNum === currentPage ? "font-bold" : "font-normal"
                  } text-[#000000]`}
                >
                  {pageNum}
                </Link>
              );
            })}

            <Link
              href={
                currentPage < totalPages
                  ? buildDashboardHref(currentPage + 1, sort.value)
                  : "#"
              }
              className={`text-[#000000] ${currentPage >= totalPages ? "opacity-30 pointer-events-none" : ""}`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M6 4L10 8L6 12"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
