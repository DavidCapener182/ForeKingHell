import type postgres from "postgres";

export async function seedSpeedReadings(db: ReturnType<typeof postgres>, sessionId: string) {
  const [s] =
    await db`select user_id,club_id from fkh_shots where session_id=${sessionId} and club_type='7 Iron' limit 1`;
  await db`update fkh_shots set club_data_est_type='0', club_speed_mph=78+0.2*(shot_number % 7),source_raw_json=jsonb_build_object('id',id) where club_id=${s.club_id} and user_id=${s.user_id}`;
  const [training] =
    await db`insert into fkh_speed_training_sessions (user_id,club_id,session_date,title,implement_label,avg_speed_mph,min_speed_mph,max_speed_mph,swing_count)
   values (${s.user_id},${s.club_id},now(),'Speed block','7 Iron',82.5,81,84,4) returning id`;
  await db`insert into fkh_speed_training_swings (user_id,speed_session_id,swing_number,club_speed_mph)
   select ${s.user_id},${training.id},i,80+i from generate_series(1,4) i`;
  await db`insert into fkh_speed_training_goals (user_id,club_id,goal_key,target_speed_mph) values(${s.user_id},${s.club_id},${"club:" + s.club_id},86)`;
  return s.club_id;
}
