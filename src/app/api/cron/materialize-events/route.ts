import { NextResponse } from 'next/server'
import { generateAllRecurringEvents } from '@/lib/services/recurring-events'

/**
 * Cron endpoint to materialize recurring events
 * Triggered by Vercel Cron (weekly, Sunday 2am UTC)
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await generateAllRecurringEvents(7) // 7 days ahead
    return NextResponse.json(result, { status: 200 })
  } catch (error) {
    console.error('Event materialization failed:', error)

    return NextResponse.json(
      {
        error: 'Materialization failed',
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    )
  }
}

// Keep manual invocations behind the same authorization boundary.
export const POST = GET
