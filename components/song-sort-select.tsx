"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SONG_SORT_OPTIONS, type SongSortValue } from "@/lib/song-sort";

interface SongSortSelectProps {
  value: SongSortValue;
}

export function SongSortSelect({ value }: SongSortSelectProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const handleValueChange = (nextSort: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("page");
    if (nextSort === "recent") {
      params.delete("sort");
    } else {
      params.set("sort", nextSort);
    }
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return (
    <div className="flex items-center gap-3">
      <span className="font-sans text-base font-bold uppercase text-foreground">
        Trier par
      </span>
      <Select value={value} onValueChange={handleValueChange}>
        <SelectTrigger
          aria-label="Trier les morceaux"
          className="h-auto w-auto min-w-52 rounded-none border-2 border-foreground bg-background px-4 py-2 font-sans text-base font-bold text-foreground hover:bg-accent focus-visible:border-foreground focus-visible:ring-0"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="rounded-none border-2 border-foreground bg-popover p-1">
          {SONG_SORT_OPTIONS.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              className="rounded-none font-sans text-base font-semibold focus:bg-accent focus:text-accent-foreground"
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
