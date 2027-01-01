import type postgres from "postgres";

export async function seedRoundHistory(db: ReturnType<typeof postgres>, sessionId: string) {
  const [venue] = await db`select c.name, c.id as course, t.id as tee,t.name as tee_name
    from fkh_courses c join fkh_tee_sets t on t.course_id=c.id where c.visibility='shared'
    and (select count(*) from fkh_holes where tee_set_id=t.id)=18
    order by (t.par=71) desc, c.name, t.name limit 1`;
  const holes =
    await db`select hole_number,par,yards from fkh_holes where tee_set_id=${venue.tee} order by hole_number`;
  const ids: string[] = [];
  for (const [index, extra] of [0, 4, 2, 6].entries()) {
    const card = holes.map(({ hole_number, par, yards }) => {
      const delta =
        hole_number === 5
          ? -1
          : [2, 9, 16].includes(hole_number)
            ? 2
            : [4, 7, 11, 14].includes(hole_number) ||
                [1, 3, 6, 8, 10, 12].slice(0, extra).includes(hole_number)
              ? 1
              : 0;
      return {
        holeNumber: hole_number,
        par,
        yards,
        score: par + delta,
        putts: delta < 0 ? 1 : 2,
        penalties: 0,
        fairwayHit: par === 3 ? null : !delta,
        gir: delta <= 0,
      };
    });
    const [round] = await db`insert into fkh_sessions
      (user_id,source,type,play_context,date,course_name,course_id,tee_set_id,round_status,scorecard_json,raw_csv_text)
      select user_id,'manual','real_round','on_course',date_trunc('day', now()) - ${1 + index * 7} * interval '1 day',
      ${venue.name},${venue.course},${venue.tee},'complete',${db.json(card)},'' from fkh_sessions where id=${sessionId} returning id`;
    ids.push(round.id);
  }
  return { venue, ids };
}
