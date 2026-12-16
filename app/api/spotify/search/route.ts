import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

const SPOTIFY_API = "https://api.spotify.com/v1"
const SPOTIFY_ACCOUNTS = "https://accounts.spotify.com/api/token"

interface SpotifyTrack {
  id: string
  name: string
  artists: Array<{ name: string }>
  album: {
    name: string
    images: Array<{ url: string; width: number | null; height: number | null }>
  }
  external_urls: { spotify: string }
  duration_ms: number
}

export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour rechercher un morceau." }, { status: 401 })
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET

  if (!clientId || !clientSecret) {
    return NextResponse.json(
      { error: "Spotify n’est pas encore configuré. Ajoutez SPOTIFY_CLIENT_ID et SPOTIFY_CLIENT_SECRET dans les variables d’environnement du projet." },
      { status: 503 },
    )
  }

  const query = new URL(request.url).searchParams.get("q")?.trim()
  if (!query || query.length < 2 || query.length > 100) {
    return NextResponse.json({ error: "Saisissez entre 2 et 100 caractères pour rechercher." }, { status: 400 })
  }

  try {
    const tokenResponse = await fetch(SPOTIFY_ACCOUNTS, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ grant_type: "client_credentials" }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })

    if (!tokenResponse.ok) {
      console.error("Spotify token request failed", tokenResponse.status)
      return NextResponse.json({ error: "Spotify n’a pas pu autoriser la recherche. Vérifiez les identifiants configurés." }, { status: 502 })
    }

    const { access_token: accessToken } = (await tokenResponse.json()) as { access_token: string }
    const params = new URLSearchParams({ q: query, type: "track", limit: "8", market: "FR" })
    const searchResponse = await fetch(`${SPOTIFY_API}/search?${params}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })

    if (!searchResponse.ok) {
      console.error("Spotify track search failed", searchResponse.status)
      return NextResponse.json({ error: "La recherche Spotify est momentanément indisponible. Réessayez dans un instant." }, { status: 502 })
    }

    const data = (await searchResponse.json()) as { tracks?: { items?: SpotifyTrack[] } }
    const tracks = (data.tracks?.items ?? []).map((track) => ({
      id: track.id,
      title: track.name,
      artist: track.artists.map((artist) => artist.name).join(", "),
      album: track.album.name,
      artwork: track.album.images[track.album.images.length - 1]?.url ?? null,
      spotifyUrl: track.external_urls.spotify,
      durationMs: track.duration_ms,
    }))

    return NextResponse.json({ tracks }, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("Spotify search request failed", error)
    return NextResponse.json({ error: "Impossible de joindre Spotify pour le moment. Réessayez dans un instant." }, { status: 502 })
  }
}
