export type Call =
  | { t: 'intro'; home: string; away: string; weather: string }
  | { t: 'snap'; qb: string; play: string }
  | { t: 'complete'; qb: string; to: string; yds: number; first: boolean }
  | { t: 'drop'; to: string }
  | { t: 'incomplete'; qb: string }
  | { t: 'sack'; qb: string; yds: number }
  | { t: 'run'; name: string; yds: number; first: boolean }
  | { t: 'broken'; name: string }
  | { t: 'td'; name: string; yds: number }
  | { t: 'int'; by: string; qb: string }
  | { t: 'fumble'; lost: boolean; name: string }
  | { t: 'fg'; good: boolean; dist: number; name: string }
  | { t: 'punt'; tb: boolean; yds: number }
  | { t: 'touchback'; spot: string }
  | { t: 'safety' }
  | { t: 'penalty'; name: string; decision: string }
  | { t: 'redzone' }
  | { t: 'two' }
  | { t: 'timeout'; team: string; left: number }
  | { t: 'fourth'; n: number }
  | { t: 'downs' }
  | { t: 'try'; good: boolean; two: boolean }
  | { t: 'ot'; playoff: boolean }
  | { t: 'final'; text: string }
  | { t: 'defense'; text: string }
  | { t: 'spike' }
  | { t: 'kneel' }
  | { t: 'grounding' }
  | { t: 'half' }
  | { t: 'quarter'; label: string }
  | { t: 'big'; text: string; color: string };

export interface Feed {
  pbp: string;
  color: string;
  priority: number;
}

export interface CallCtx {
  q: number;
  clock: string;
  clutch: boolean;
  down: string;
  n: number;
}

function pick(n: number, lines: string[]): string {
  return lines[Math.abs(n) % lines.length];
}

function yds(n: number): string {
  const v = Math.round(n);
  if (v === 0) return 'no gain';
  if (v > 0) return `${v} yard${v === 1 ? '' : 's'}`;
  return `a loss of ${Math.abs(v)}`;
}

export function announce(ev: Call, ctx: CallCtx): Feed {
  const n = ctx.n;
  const clutch = ctx.clutch ? ' This is a one-score game.' : '';
  switch (ev.t) {
    case 'intro':
      return {
        pbp: pick(n, [
          `Welcome to today's game. ${ev.away} at ${ev.home}.`,
          `We're underway shortly. ${ev.home} hosting ${ev.away}.`,
        ]),
        color: pick(n, [`Conditions: ${ev.weather}. Let's see who handles it.`, `A ${ev.weather} afternoon for football.`]),
        priority: 2,
      };
    case 'snap':
      return {
        pbp: pick(n, [`${ev.qb} sends them in motion. ${ev.play}.`, `The snap is coming. ${ev.play} is the call.`]),
        color: ctx.q >= 4 ? 'Every snap has a little more weight now.' : 'Watch the release, not just the pocket.',
        priority: 0,
      };
    case 'complete': {
      const big = ev.yds >= 20;
      return {
        pbp: big
          ? pick(n, [
              `Down the field! ${ev.qb} to ${ev.to} for ${yds(ev.yds)}!`,
              `${ev.to} is wide open. That's ${yds(ev.yds)}!`,
            ])
          : pick(n, [
              `${ev.qb} finds ${ev.to} for ${yds(ev.yds)}.`,
              `Complete to ${ev.to}. ${yds(ev.yds)} on the catch.`,
            ]),
        color: ev.first
          ? pick(n, ['Move the chains.', 'That is a first down, and they needed it.', 'Fresh set of downs.'])
          : big
            ? 'The coverage was a step late and he made them pay.'
            : 'Just a chain-mover if they can finish the drive.',
        priority: big || ev.first ? 2 : 1,
      };
    }
    case 'drop':
      return {
        pbp: `${ev.to} had it and put it on the ground. Incomplete.`,
        color: 'You have to hold that one. The window was there.',
        priority: 1,
      };
    case 'incomplete':
      return {
        pbp: pick(n, [`${ev.qb} lets it go, and it's incomplete.`, 'Thrown away from the coverage. Incomplete.']),
        color: 'Clock stops. They will take the next snap with a clear head.',
        priority: 1,
      };
    case 'sack':
      return {
        pbp: pick(n, [`Sack! ${ev.qb} is dropped for ${yds(ev.yds)}.`, `The pocket collapses. ${ev.qb} goes down.`]),
        color: pick(n, ['That rush won the rep clean.', 'You cannot hold the ball that long against this front.']),
        priority: 3,
      };
    case 'run':
      return {
        pbp:
          ev.yds >= 15
            ? `${ev.name} bursts through for ${yds(ev.yds)}!`
            : `${ev.name} for ${yds(ev.yds)}.`,
        color: ev.first ? 'And that will move the sticks.' : ev.yds >= 12 ? 'He found a crease and did not waste it.' : 'Tough yards, but they stay on schedule.',
        priority: ev.yds >= 15 || ev.first ? 2 : 1,
      };
    case 'broken':
      return {
        pbp: `${ev.name} sheds the tackle!`,
        color: 'Broken tackle. That is power and balance.',
        priority: 2,
      };
    case 'td':
      return {
        pbp: pick(n, [
          `Touchdown! ${ev.name} takes it in from ${Math.max(1, Math.round(ev.yds))} out!`,
          `He's gone! ${ev.name} scores!`,
        ]),
        color: pick(n, [`What a finish to the drive.${clutch}`, 'The end zone is loud. They will take the points.']),
        priority: 3,
      };
    case 'int':
      return {
        pbp: pick(n, [`Intercepted! ${ev.by} jumps the route.`, `${ev.qb} is picked by ${ev.by}!`]),
        color: 'The defense stole that one. Momentum just flipped.',
        priority: 3,
      };
    case 'fumble':
      return {
        pbp: ev.lost ? `Fumble! ${ev.name} loses it.` : `${ev.name} puts it on the ground and it stays with the offense.`,
        color: ev.lost ? 'That is a live ball and the defense comes away with it.' : 'Big recovery. The drive survives.',
        priority: 3,
      };
    case 'fg':
      return {
        pbp: ev.good ? `${ev.name} splits the uprights from ${ev.dist}.` : `${ev.dist} yards, and ${ev.name} misses it.`,
        color: ev.good ? 'Three points on the board.' : 'The snap and hold were fine. The kick just sailed.',
        priority: 3,
      };
    case 'punt':
      return {
        pbp: ev.tb ? `Punt into the end zone. Touchback.` : `Punt of ${Math.round(ev.yds)} yards.`,
        color: ev.tb ? 'They will start at their own 20.' : 'Field position game now.',
        priority: 1,
      };
    case 'touchback':
      return { pbp: `Touchback. ${ev.spot}.`, color: 'No return. They will take the spot and go to work.', priority: 1 };
    case 'safety':
      return {
        pbp: 'Safety! Two points, and they have to kick it away.',
        color: 'That is a disaster for the offense. Free kick coming.',
        priority: 3,
      };
    case 'penalty':
      return {
        pbp: `Flag on the play. ${ev.name}.`,
        color: ev.decision,
        priority: 2,
      };
    case 'redzone':
      return {
        pbp: 'They are in the red zone.',
        color: 'The field shrinks. Windows get tighter, and the crowd gets louder.',
        priority: 2,
      };
    case 'two':
      return {
        pbp: 'Two-minute warning.',
        color: `Clock management is the whole game now. ${ctx.clock} left in the half.`,
        priority: 3,
      };
    case 'timeout':
      return {
        pbp: `Timeout, ${ev.team}. ${ev.left} remaining.`,
        color: 'They stop the clock and reset the play clock.',
        priority: 1,
      };
    case 'fourth':
      return {
        pbp: `Fourth and ${ev.n === 0 ? 'inches' : ev.n}.`,
        color: 'Go for it, kick it, or give it away. Big decision.',
        priority: 2,
      };
    case 'downs':
      return { pbp: 'Turnover on downs.', color: 'They left it on the field. The other sideline takes over.', priority: 3 };
    case 'try':
      return {
        pbp: ev.two ? (ev.good ? 'The two-point try is good!' : 'Two-point try fails.') : ev.good ? 'Extra point is good.' : 'The extra point is no good.',
        color: ev.two ? 'They wanted two and lived with the risk.' : 'From the 15, that should be routine.',
        priority: 2,
      };
    case 'ot':
      return {
        pbp: 'Overtime.',
        color: ev.playoff
          ? 'Playoff rules: both teams are guaranteed a possession unless the defense scores.'
          : 'Regular season: a touchdown on the opening drive can end it. A field goal gives the opponent a chance.',
        priority: 3,
      };
    case 'final':
      return { pbp: ev.text, color: 'That is the ballgame.', priority: 3 };
    case 'defense':
      return { pbp: ev.text, color: 'The defense is on the field. Bend, do not break.', priority: 1 };
    case 'spike':
      return { pbp: 'Spike. The clock stops.', color: 'They burn a down to keep the time.', priority: 2 };
    case 'kneel':
      return { pbp: 'Victory formation. The quarterback takes a knee.', color: 'They are not giving the ball away.', priority: 1 };
    case 'grounding':
      return {
        pbp: 'Intentional grounding. Loss of down and ten yards.',
        color: 'No receiver in the area, and he was under pressure. That is on the quarterback.',
        priority: 3,
      };
    case 'half':
      return { pbp: 'Halftime.', color: 'They will flip ends and kick the other way.', priority: 2 };
    case 'quarter':
      return { pbp: ev.label, color: 'Same field position. New quarter.', priority: 1 };
    case 'big':
      return { pbp: ev.text, color: ev.color, priority: 2 };
  }
}
