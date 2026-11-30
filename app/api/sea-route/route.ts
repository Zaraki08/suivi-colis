import { NextResponse } from 'next/server'
import { seaRouteMulti } from 'searoute-ts'
import { DEFAULT_MARNET } from 'searoute-ts/marnet-50km'
import { z } from 'zod'

const point = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
})
const bodySchema = z.object({ points: z.array(point).min(2).max(20) })
const requests = new Map<string, number[]>()

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const now = Date.now()
  const recent = (requests.get(ip) ?? []).filter((time) => now - time < 60_000)
  if (recent.length >= 10) {
    return NextResponse.json({ error: 'Trop de demandes. Réessayez dans une minute.' }, { status: 429 })
  }
  requests.set(ip, [...recent, now])

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Coordonnées invalides.' }, { status: 400 })
  }

  try {
    const route = seaRouteMulti(
      parsed.data.points.map(({ lat, lng }) => [lng, lat] as [number, number]),
      { units: 'kilometers', network: DEFAULT_MARNET },
    )
    const coordinates = route.geometry?.coordinates
    if (route.geometry?.type !== 'LineString' || !Array.isArray(coordinates) || coordinates.length < 2) {
      return NextResponse.json({ error: 'Aucune route maritime trouvée.' }, { status: 422 })
    }

    const validCoordinates = coordinates.every((coordinate: unknown) =>
      Array.isArray(coordinate) && coordinate.length >= 2 &&
      Number.isFinite(coordinate[0]) && Number.isFinite(coordinate[1]) &&
      Math.abs(coordinate[0]) <= 180 && Math.abs(coordinate[1]) <= 90,
    )
    if (!validCoordinates) {
      return NextResponse.json({ error: 'La route calculée est invalide.' }, { status: 502 })
    }

    return NextResponse.json({
      coordinates,
      distance: Number.isFinite(route.properties?.length) ? route.properties.length * 1000 : null,
      duration: null,
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('SeaRoute : calcul impossible', error instanceof Error ? error.name : 'unknown')
    return NextResponse.json({ error: 'Aucune route navigable trouvée entre ces lieux.' }, { status: 422 })
  }
}
