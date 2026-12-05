import { parseCsv, parseHevyDate, workoutsFromHevy } from "../lib/hevy";

const CSV = [
  '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
  '"Legs, day A","4 Dec 2026, 18:30","4 Dec 2026, 19:25","Felt ""strong""","Squat (Barbell)",,"",0,"warmup",40,10,,,',
  '"Legs, day A","4 Dec 2026, 18:30","4 Dec 2026, 19:25","Felt ""strong""","Squat (Barbell)",,"",1,"normal",60,8,,,8',
  '"Legs, day A","4 Dec 2026, 18:30","4 Dec 2026, 19:25","Felt ""strong""","Squat (Barbell)",,"",2,"failure",60,6,,,',
  '"Legs, day A","4 Dec 2026, 18:30","4 Dec 2026, 19:25","Felt ""strong""","Plank",,"",0,"normal",,,,45,',
  '"Legs, day A","4 Dec 2026, 18:30","4 Dec 2026, 19:25","Felt ""strong""","Zorbatron Swing (Machine)",,"",0,"dropset",20,12,,,',
  '"Push","2 Dec 2026, 07:05","2 Dec 2026, 07:50","","Bench Press (Barbell)",,"",0,"normal",40,10,,,',
].join("\n");

describe("importing from Hevy", () => {
  it("reads quoted cells with commas and doubled quotes", () => {
    expect(parseCsv('a,"b, c","d ""e"""\n1,2,3')).toEqual([
      ["a", "b, c", 'd "e"'],
      ["1", "2", "3"],
    ]);
  });

  it("reads Hevy's dates as local time", () => {
    const d = parseHevyDate("4 Dec 2026, 18:30");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 4, 18, 30]);
    expect(parseHevyDate("2026-12-04 07:05:00").getHours()).toBe(7);
  });

  it("turns each workout into Selena's, with its day, time, exercises and set types", () => {
    const { workouts, exercises } = workoutsFromHevy(CSV);
    expect(workouts).toHaveLength(2);
    const [legs, push] = workouts;
    expect(legs).toMatchObject({ name: "Legs, day A", date: "2026-12-04", note: 'Felt "strong"', source: "hevy" });
    expect((legs.endedAt - legs.startedAt) / 60000).toBe(55);
    expect(legs.exercises).toHaveLength(3);
    expect(legs.exercises[0].sets.map((s) => [s.kind, s.kg, s.reps])).toEqual([
      ["warmup", "40", "10"],
      ["normal", "60", "8"],
      ["failure", "60", "6"],
    ]);
    expect(legs.exercises[0].sets.every((s) => s.done)).toBe(true);
    expect(legs.exercises[1]).toMatchObject({ type: "duration", sets: [expect.objectContaining({ seconds: "45" })] });
    // an exercise Selena doesn't know becomes one of her own, named as in Hevy
    expect(exercises).toEqual([expect.objectContaining({ name: "Zorbatron Swing (Machine)", eq: "machine", custom: true })]);
    expect(legs.exercises[2]).toMatchObject({ id: exercises[0].id, sets: [expect.objectContaining({ kind: "drop" })] });
    expect(push.date).toBe("2026-12-02");
  });

  it("refuses a file that isn't from Hevy", () => {
    expect(() => workoutsFromHevy("name,amount\nx,1")).toThrow("not-hevy");
  });
});
