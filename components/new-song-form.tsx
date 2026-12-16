"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, ChevronDown, ChevronUp, Search, Music2, ExternalLink } from "lucide-react"
import type { Instrument, InstrumentElement, ElementEvaluation } from "@/lib/types/database"
import { MusicNoteRating } from "@/components/music-note-rating"

interface SpotifySearchTrack {
  id: string
  title: string
  artist: string
  album: string
  artwork: string | null
  spotifyUrl: string
  durationMs: number
}

export function NewSongForm() {
  const [title, setTitle] = useState("")
  const [spotifyQuery, setSpotifyQuery] = useState("")
  const [spotifyTracks, setSpotifyTracks] = useState<SpotifySearchTrack[]>([])
  const [spotifyError, setSpotifyError] = useState<string | null>(null)
  const [isSearchingSpotify, setIsSearchingSpotify] = useState(false)
  const [selectedSpotifyTrack, setSelectedSpotifyTrack] = useState<string | null>(null)
  const [artist, setArtist] = useState("")
  const [partitionUrl, setPartitionUrl] = useState("")
  const [musicUrl, setMusicUrl] = useState("")
  const [notes, setNotes] = useState("")
  const [instrumentId, setInstrumentId] = useState<string>("")
  const [instruments, setInstruments] = useState<Instrument[]>([])
  const [instrumentElements, setInstrumentElements] = useState<InstrumentElement[]>([])
  const [evaluations, setEvaluations] = useState<Record<string, ElementEvaluation>>({})
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showOptionalElements, setShowOptionalElements] = useState(false)
  const [activatedOptionalElements, setActivatedOptionalElements] = useState<Set<string>>(new Set())
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const loadInstruments = async () => {
      const { data } = await supabase.from("instruments").select("*").order("name")
      if (data) {
        setInstruments(data)
        if (data.length === 1) {
          setInstrumentId(data[0].id)
        }
      }
    }
    loadInstruments()
  }, [supabase])

  useEffect(() => {
    const loadElements = async () => {
      if (!instrumentId) {
        setInstrumentElements([])
        setEvaluations({})
        return
      }

      const { data } = await supabase
        .from("instrument_elements")
        .select("*")
        .eq("instrument_id", instrumentId)
        .order("order_index")

      if (data) {
        setInstrumentElements(data)
        const initialEvals: Record<string, ElementEvaluation> = {}
        data.forEach((elem) => {
          initialEvals[elem.id] = {
            instrument_element_id: elem.id,
            level: elem.is_mandatory ? 1 : null,
            notes: null,
          }
        })
        setEvaluations(initialEvals)
        setActivatedOptionalElements(new Set())
        setShowOptionalElements(false)
      }
    }
    loadElements()
  }, [instrumentId, supabase])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error("Non authentifié")

      const { data: song, error: insertError } = await supabase
        .from("songs")
        .insert({
          user_id: user.id,
          title,
          artist: artist || null,
          notes: notes || null,
          partition_url: partitionUrl || null,
          music_url: musicUrl || null,
          instrument_id: instrumentId || null,
        })
        .select()
        .single()

      if (insertError) throw insertError

      const evaluationsToInsert = Object.values(evaluations)
        .filter((ev) => ev.level !== null)
        .map((ev) => ({
          song_id: song.id,
          user_id: user.id,
          instrument_element_id: ev.instrument_element_id,
          level: ev.level,
          notes: ev.notes,
          evaluated_at: new Date().toISOString(),
        }))

      if (evaluationsToInsert.length > 0) {
        const { error: evalError } = await supabase.from("evaluations").insert(evaluationsToInsert)
        if (evalError) throw evalError
      }

      router.push(`/dashboard/songs/${song.id}`)
      router.refresh()
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "Une erreur s'est produite")
    } finally {
      setIsLoading(false)
    }
  }

  const searchSpotify = async () => {
    const query = spotifyQuery.trim()
    if (query.length < 2) {
      setSpotifyError("Saisissez au moins 2 caractères.")
      setSpotifyTracks([])
      return
    }

    setIsSearchingSpotify(true)
    setSpotifyError(null)
    setSpotifyTracks([])

    try {
      const response = await fetch(`/api/spotify/search?q=${encodeURIComponent(query)}`)
      const data = (await response.json()) as { tracks?: SpotifySearchTrack[]; error?: string }
      if (!response.ok) throw new Error(data.error ?? "La recherche Spotify a échoué.")
      setSpotifyTracks(data.tracks ?? [])
      if (!data.tracks?.length) setSpotifyError("Aucun morceau trouvé. Essayez un autre titre ou artiste.")
    } catch (error) {
      setSpotifyError(error instanceof Error ? error.message : "La recherche Spotify a échoué.")
    } finally {
      setIsSearchingSpotify(false)
    }
  }

  const selectSpotifyTrack = (track: SpotifySearchTrack) => {
    setTitle(track.title)
    setArtist(track.artist)
    setMusicUrl(track.spotifyUrl)
    setSelectedSpotifyTrack(track.id)
    setSpotifyTracks([])
    setSpotifyError(null)
  }

  const getLevelLabel = (level: number | null): string => {
    switch (level) {
      case 1:
        return "Découverte"
      case 2:
        return "En cours"
      case 3:
        return "Acquis de base"
      case 4:
        return "Solide"
      case 5:
        return "Maîtrisé"
      default:
        return "Non évalué"
    }
  }

  const mandatoryElements = instrumentElements.filter((el) => el.is_mandatory)
  const optionalElements = instrumentElements.filter((el) => !el.is_mandatory)

  const handleOptionalRating = (elementId: string, level: number) => {
    setActivatedOptionalElements((prev) => new Set(prev).add(elementId))
    setEvaluations((prev) => ({
      ...prev,
      [elementId]: { ...prev[elementId], level },
    }))
  }

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <div className="flex flex-col gap-6">
        <div className="space-y-6 max-w-3xl">
          <h2 className="font-sans text-[28px] font-extrabold leading-8 text-foreground">
            Information sur le morceau
          </h2>

          <div className="space-y-1.5">
            <label className="font-sans text-lg font-bold uppercase text-foreground">
              Titre du morceau <span className="text-destructive">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                setSelectedSpotifyTrack(null)
              }}
              className="w-full h-10 px-3 border-2 border-foreground bg-transparent font-sans text-lg"
            />
          </div>

          <section className="space-y-3 border-2 border-foreground p-4" aria-labelledby="spotify-search-heading">
            <div>
              <h3 id="spotify-search-heading" className="font-sans text-lg font-bold uppercase text-foreground">
                Choisir sur Spotify
              </h3>
              <p className="font-sans text-base text-muted-foreground">
                Recherchez un titre ou un artiste, puis sélectionnez le bon morceau.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label htmlFor="spotify-track-search" className="sr-only">Rechercher un titre ou un artiste sur Spotify</label>
              <input
                id="spotify-track-search"
                type="search"
                value={spotifyQuery}
                onChange={(event) => setSpotifyQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                    event.preventDefault()
                    void searchSpotify()
                  }
                }}
                placeholder="Ex. La vie en rose, Édith Piaf"
                maxLength={100}
                className="h-10 min-w-0 flex-1 border-2 border-foreground bg-transparent px-3 font-sans text-lg"
              />
              <Button type="button" onClick={() => void searchSpotify()} disabled={isSearchingSpotify} className="font-sans text-base font-bold">
                {isSearchingSpotify ? "Recherche…" : <><Search aria-hidden="true" /> Rechercher</>}
              </Button>
            </div>
            {spotifyError && (
              <p role="status" className="font-sans text-base text-muted-foreground">
                {spotifyError}
                {spotifyError.includes("SPOTIFY_CLIENT_ID") && (
                  <span className="block">Dans Vercel, ouvrez Settings → Vars et ajoutez ces deux variables côté serveur (sans préfixe NEXT_PUBLIC). Redémarrez ensuite l’application.</span>
                )}
              </p>
            )}
            {spotifyTracks.length > 0 && (
              <ul className="flex flex-col divide-y-2 divide-border border-y-2 border-border" aria-label="Résultats Spotify">
                {spotifyTracks.map((track) => (
                  <li key={track.id}>
                    <button
                      type="button"
                      onClick={() => selectSpotifyTrack(track)}
                      className="flex w-full items-center gap-3 py-3 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {track.artwork ? (
                        <img src={track.artwork} alt={`Pochette de ${track.album}`} width={48} height={48} className="size-12 shrink-0 object-cover" />
                      ) : (
                        <span className="flex size-12 shrink-0 items-center justify-center bg-muted" aria-hidden="true"><Music2 /></span>
                      )}
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-sans text-base font-bold">{track.title}</span>
                        <span className="truncate font-sans text-sm text-muted-foreground">{track.artist} · {track.album}</span>
                      </span>
                      <ExternalLink aria-hidden="true" className="shrink-0" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {selectedSpotifyTrack && (
              <p role="status" className="font-sans text-base font-bold text-primary">Morceau Spotify sélectionné : les champs titre, artiste et lien ont été remplis.</p>
            )}
          </section>

          <div className="space-y-1.5">
            <label className="font-sans text-lg font-bold uppercase text-foreground">
              Artiste
            </label>
            <input
              type="text"
              value={artist}
              onChange={(e) => {
                setArtist(e.target.value)
                setSelectedSpotifyTrack(null)
              }}
              className="w-full h-10 px-3 border-2 border-foreground bg-transparent font-sans text-lg"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-sans text-lg font-bold uppercase text-foreground">
              Lien vers la partition
            </label>
            <input
              value={partitionUrl}
              onChange={(e) => setPartitionUrl(e.target.value)}
              className="w-full h-10 px-3 border-2 border-foreground bg-transparent font-sans text-lg"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-sans text-lg font-bold uppercase text-foreground">
              Lien vers la musique (Youtube, Spotify, Deezer...)
            </label>
            <input
              value={musicUrl}
              onChange={(e) => {
                setMusicUrl(e.target.value)
                setSelectedSpotifyTrack(null)
              }}
              className="w-full h-10 px-3 border-2 border-foreground bg-transparent font-sans text-lg"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-sans text-lg font-bold uppercase text-foreground">
              Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              className="w-full px-3 py-2 border-2 border-foreground bg-transparent font-sans text-lg focus:outline-none focus:ring-2 focus:ring-primary resize-none"
            />
          </div>
        </div>

        {/* Right Column - Éléments d'apprentissage */}
        <div className="space-y-6">
          <h2 className="font-sans text-[28px] font-black leading-8 text-foreground">
            Éléments d'apprentissage
          </h2>

          <div className="space-y-1.5">
            <label className="font-sans text-lg font-extrabold uppercase text-foreground">
              Instrument <span className="text-destructive">*</span>
            </label>
              <div className="relative w-fit">
              <select
                value={instrumentId}
                onChange={(e) => setInstrumentId(e.target.value)}
                required
                className="w-full min-w-[180px] h-10 px-3 pr-10 border-foreground bg-transparent font-sans text-lg focus:outline-none focus:ring-2 focus:ring-primary appearance-none cursor-pointer"
                style={{ borderWidth: "2px" }}
              >
                <option value="">Choisir</option>
                {instruments.map((instrument) => (
                  <option key={instrument.id} value={instrument.id}>
                    {instrument.name}
                  </option>
                ))}
              </select>

              <ChevronDown
                className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground pointer-events-none"
              />
            </div>
          </div>

          {/* Learning Elements */}
          {instrumentId && instrumentElements.length > 0 && (
            <div className="space-y-4">
              <p className="font-sans text-lg text-foreground/60">
                Auto-évalue ton niveau pour chaque élément d'apprentissage :)
              </p>
              <div className="grid sm:grid-cols-3 gap-4 ">
              {/* Mandatory elements */}
              {mandatoryElements.map((element) => (
                <div
                  key={element.id}
                  className="p-4 border-2 border-foreground"
                  style={{ borderWidth: "2px" }}
                >
                  <div className="space-y-0.5 mb-3">
                    <h3 className="font-sans text-2xl font-bold text-foreground">
                      {element.name} <span className="text-destructive">*</span>
                    </h3>
                    {element.description && (
                      <p className="font-sans text-lg font-regular text-foreground">
                        {element.description}
                      </p>
                    )}
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <MusicNoteRating
                      value={evaluations[element.id]?.level ?? null}
                      onChange={(level) =>
                        setEvaluations((prev) => ({
                          ...prev,
                          [element.id]: { ...prev[element.id], level },
                        }))
                      }
                    />
                    <span className="font-sans text-lg font-regular text-foreground/40">
                      {getLevelLabel(evaluations[element.id]?.level ?? null)}
                    </span>
                  </div>
                </div>
              ))}
</div>
              {/* Optional elements toggle */}
              {optionalElements.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowOptionalElements(!showOptionalElements)}
                    className="flex items-center gap-2 font-sans text-lg font-bold text-foreground/60 hover:text-foreground transition-colors cursor-pointer"
                  >
                    {showOptionalElements ? (
                      <ChevronUp className="h-5 w-5" />
                    ) : (
                      <ChevronDown className="h-5 w-5" />
                    )}
                    {"Éléments optionnels"}
                  </button>

                  {showOptionalElements && (
                    <div className="space-y-4">
                      <div className="grid sm:grid-cols-3 gap-4">
                      {optionalElements.map((element) => {
                        const isActivated = activatedOptionalElements.has(element.id)
                        const currentLevel = evaluations[element.id]?.level ?? null

                        return (
                          <div
                            key={element.id}
                            className="p-4 border-2 border-foreground"
                            style={{ borderWidth: "2px" }}
                          >
                            <div className="space-y-0.5 mb-3">
                              <h3 className="font-sans text-2xl font-bold text-foreground">
                                {element.name}
                              </h3>
                              {element.description && (
                                <p className="font-sans text-lg font-regular text-foreground">
                                  {element.description}
                                </p>
                              )}
                            </div>
                            
                            <div className="flex items-center gap-3">
                              <MusicNoteRating
                                value={currentLevel}
                                onChange={(level) => handleOptionalRating(element.id, level)}
                              />
                              <span className="font-sans text-lg font-regular text-foreground/40">
                                {isActivated ? getLevelLabel(currentLevel) : "Non évalué"}
                              </span>
                            </div>
                            
                          </div>
                        )
                      })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Validation button */}
          <div className="flex justify-end pt-4 gap-4">
            {error && <p className="text-sm text-destructive mr-4">{error}</p>}
            <Button
              className="border-2 border-(--beige-900) bg-transparent text-(--beige-900) hover:bg-(--beige-900)/10 disabled:border-(--beige-400) disabled:text-(--beige-400)font-sans text-xl font-extrabold uppercase h-auto flex items-center gap-5"
            
            onClick={() => router.back()}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              disabled={isLoading || !instrumentId}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-sans text-xl font-extrabold uppercase h-auto flex items-center gap-5"
            >
              {isLoading ? "Validation..." : "Valider"}
              <Plus className="h-4 w-4" strokeWidth={4} />
            </Button>
          </div>
        </div>
      </div>
    </form>
  )
}
