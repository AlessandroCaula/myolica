// Where the sun is, by calculation (no data source): the "sunrise equation", accurate to about a minute.
// https://en.wikipedia.org/wiki/Sunrise_equation

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
/** Julian day number of 2000-01-01 12:00 UTC, the equation's starting point. */
const J2000 = 2_451_545;
const UNIX_EPOCH_JD = 2_440_587.5;

/** The sun's centre this far below the horizon: refraction and the sun's radius make it visible at -0.833°. */
const SUNRISE = -0.833;
/** Civil twilight: until -6° it's light enough to be outside without lamps. */
const CIVIL = -6;

const toMs = (julian: number) => (julian - UNIX_EPOCH_JD) * DAY_MS;

/** When the sun crosses `altitude` that day, or whether it stays above (`"up"`) or below (`"down"`) all day. */
type Crossing = { rise: number; set: number } | "up" | "down";

export interface SunDay {
  /** Times in ms since 1970; missing when the sun doesn't rise or set (polar day or night). */
  rise?: number;
  set?: number;
  dawn?: number;
  dusk?: number;
  noon: number;
  /** Seconds of daylight, from sunrise to sunset. */
  length: number;
}

/**
 * The sun on a calendar day (`date` at 00:00 UTC, e.g. `Date.UTC(2026, 9, 26)`), at a place. The day is the one
 * whose solar noon falls on that date at the place's longitude, which matches its local calendar day.
 */
export function sunDay(date: number, latitude: number, longitude: number): SunDay {
  const day = Math.round((date + DAY_MS / 2) / DAY_MS + UNIX_EPOCH_JD - J2000);
  const meanNoon = day - longitude / 360;
  const anomaly = (357.5291 + 0.98560028 * meanNoon) % 360;
  const center =
    1.9148 * Math.sin(anomaly * RAD) + 0.02 * Math.sin(2 * anomaly * RAD) + 0.0003 * Math.sin(3 * anomaly * RAD);
  const eclipticLongitude = (anomaly + center + 180 + 102.9372) % 360;
  const noon = J2000 + meanNoon + 0.0053 * Math.sin(anomaly * RAD) - 0.0069 * Math.sin(2 * eclipticLongitude * RAD);
  const declination = Math.asin(Math.sin(eclipticLongitude * RAD) * Math.sin(23.4397 * RAD));

  const crossing = (altitude: number): Crossing => {
    const cos =
      (Math.sin(altitude * RAD) - Math.sin(latitude * RAD) * Math.sin(declination)) /
      (Math.cos(latitude * RAD) * Math.cos(declination));
    if (cos < -1) return "up";
    if (cos > 1) return "down";
    const half = Math.acos(cos) / RAD / 360;
    return { rise: toMs(noon - half), set: toMs(noon + half) };
  };

  const sun = crossing(SUNRISE);
  const civil = crossing(CIVIL);
  const length = sun === "up" ? 86_400 : sun === "down" ? 0 : Math.round((sun.set - sun.rise) / 1000);
  return {
    ...(typeof sun === "object" && { rise: Math.round(sun.rise), set: Math.round(sun.set) }),
    ...(typeof civil === "object" && { dawn: Math.round(civil.rise), dusk: Math.round(civil.set) }),
    noon: Math.round(toMs(noon)),
    length,
  };
}
