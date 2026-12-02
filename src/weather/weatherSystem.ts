import { WeatherLevel, WeatherState } from '../types/game';

const TRANSITION_TABLE: Record<WeatherLevel, WeatherLevel[]> = {
  FAVORABLE: ['FAVORABLE', 'FAVORABLE', 'VARIABLE'],
  VARIABLE: ['FAVORABLE', 'VARIABLE', 'DÉFAVORABLE'],
  DÉFAVORABLE: ['VARIABLE', 'DÉFAVORABLE', 'DANGEREUX'],
  DANGEREUX: ['DÉFAVORABLE', 'DÉFAVORABLE', 'VARIABLE'],
};

const WEATHER_PRESETS: Record<
  WeatherLevel,
  {
    windRange: [number, number];
    waveRange: [number, number];
    rain: number;
    fog: number;
    currentStrength: number;
  }
> = {
  FAVORABLE: { windRange: [7, 13], waveRange: [0.35, 0.75], rain: 0, fog: 0.05, currentStrength: 0.25 },
  VARIABLE: { windRange: [12, 19], waveRange: [0.75, 1.35], rain: 0.2, fog: 0.16, currentStrength: 0.45 },
  DÉFAVORABLE: { windRange: [19, 27], waveRange: [1.4, 2.2], rain: 0.65, fog: 0.34, currentStrength: 0.75 },
  DANGEREUX: { windRange: [28, 38], waveRange: [2.3, 3.4], rain: 1.0, fog: 0.55, currentStrength: 1.1 },
};

export function createInitialWeather(level: WeatherLevel = 'FAVORABLE'): WeatherState {
  const preset = WEATHER_PRESETS[level];
  const windSpeedKnots = (preset.windRange[0] + preset.windRange[1]) * 0.5;
  const waveHeight = (preset.waveRange[0] + preset.waveRange[1]) * 0.5;
  // Prevailing Caribbean trade wind (Alizés) blowing roughly ENE -> WSW
  const windAngle = -Math.PI * 0.65;
  return {
    level,
    windAngle,
    windSpeedKnots,
    waveHeight,
    rainIntensity: preset.rain,
    fogDensity: preset.fog,
    lightningFlash: 0,
    currentX: Math.cos(windAngle) * preset.currentStrength,
    currentZ: Math.sin(windAngle) * preset.currentStrength,
    forecastTimer: 95,
    nextLevel: pickNextWeatherLevel(level, 0.35),
  };
}

export function pickNextWeatherLevel(current: WeatherLevel, roll = Math.random()): WeatherLevel {
  const options = TRANSITION_TABLE[current];
  const idx = Math.min(options.length - 1, Math.floor(roll * options.length));
  return options[idx];
}

export function stepWeather(weather: WeatherState, dt: number, elapsedSec: number): WeatherState {
  let next = { ...weather };
  next.forecastTimer -= dt;

  // Smooth wind direction oscillation (trade wind gusts)
  const targetWindAngle = -Math.PI * 0.65 + Math.sin(elapsedSec * 0.025) * 0.32;
  next.windAngle = next.windAngle + (targetWindAngle - next.windAngle) * Math.min(1, dt * 0.25);

  const preset = WEATHER_PRESETS[next.level];
  const targetWind =
    (preset.windRange[0] + preset.windRange[1]) * 0.5 +
    Math.sin(elapsedSec * 0.11) * ((preset.windRange[1] - preset.windRange[0]) * 0.4);
  const targetWave =
    (preset.waveRange[0] + preset.waveRange[1]) * 0.5 +
    Math.cos(elapsedSec * 0.08) * ((preset.waveRange[1] - preset.waveRange[0]) * 0.3);

  const lerpAlpha = Math.min(1, dt * 0.2);
  next.windSpeedKnots += (targetWind - next.windSpeedKnots) * lerpAlpha;
  next.waveHeight += (targetWave - next.waveHeight) * lerpAlpha;
  next.rainIntensity += (preset.rain - next.rainIntensity) * lerpAlpha;
  next.fogDensity += (preset.fog - next.fogDensity) * lerpAlpha;
  next.currentX = Math.cos(next.windAngle) * preset.currentStrength;
  next.currentZ = Math.sin(next.windAngle) * preset.currentStrength;

  // Lightning during stormy weather
  if (next.level === 'DANGEREUX') {
    if (next.lightningFlash > 0) {
      next.lightningFlash = Math.max(0, next.lightningFlash - dt * 3.2);
    } else if (Math.sin(elapsedSec * 7.3) > 0.992) {
      next.lightningFlash = 1.0;
    }
  } else {
    next.lightningFlash = 0;
  }

  if (next.forecastTimer <= 0) {
    next.level = next.nextLevel;
    next.nextLevel = pickNextWeatherLevel(next.level);
    next.forecastTimer = 95;
  }

  return next;
}

export function setWeatherLevelImmediate(weather: WeatherState, level: WeatherLevel): WeatherState {
  const preset = WEATHER_PRESETS[level];
  return {
    ...weather,
    level,
    windSpeedKnots: (preset.windRange[0] + preset.windRange[1]) * 0.5,
    waveHeight: (preset.waveRange[0] + preset.waveRange[1]) * 0.5,
    rainIntensity: preset.rain,
    fogDensity: preset.fog,
    currentX: Math.cos(weather.windAngle) * preset.currentStrength,
    currentZ: Math.sin(weather.windAngle) * preset.currentStrength,
    forecastTimer: 95,
    nextLevel: pickNextWeatherLevel(level),
  };
}

export interface DayNightLightingParams {
  phaseLabel: string;
  isNight: boolean;
  sunElevationRad: number;
  sunAzimuthRad: number;
  sunIntensity: number;
  ambientIntensity: number;
  skyTopHex: number;
  skyHorizonHex: number;
  fogHex: number;
  starOpacity: number;
  harborLightsIntensity: number;
}

export function computeDayNightParams(hours: number, weatherLevel: WeatherLevel): DayNightLightingParams {
  const h = ((hours % 24) + 24) % 24;
  // Sun rises ~6:00, zenith 12:30, sets ~18:45
  const dayProgress = (h - 6) / 12.75;
  const sunElevationRad = Math.sin(dayProgress * Math.PI) * 1.15;
  const sunAzimuthRad = dayProgress * Math.PI - Math.PI * 0.5;
  const isNight = h < 5.75 || h > 19.0;

  let phaseLabel = 'Midi';
  if (h >= 5.5 && h < 7.5) phaseLabel = 'Lever du soleil';
  else if (h >= 7.5 && h < 11.5) phaseLabel = 'Matin';
  else if (h >= 11.5 && h < 14.5) phaseLabel = 'Midi';
  else if (h >= 14.5 && h < 17.5) phaseLabel = 'Après-midi';
  else if (h >= 17.5 && h < 19.5) phaseLabel = 'Coucher du soleil';
  else phaseLabel = 'Nuit';

  const stormDim =
    weatherLevel === 'DANGEREUX' ? 0.45 : weatherLevel === 'DÉFAVORABLE' ? 0.68 : weatherLevel === 'VARIABLE' ? 0.88 : 1.0;

  const daylightFactor = Math.max(0, Math.min(1, (sunElevationRad + 0.12) / 0.8));
  const goldenFactor = Math.exp(-Math.pow((h - 6.3) / 1.1, 2)) + Math.exp(-Math.pow((h - 18.2) / 1.1, 2));

  const sunIntensity = (0.10 + daylightFactor * 1.72) * stormDim;
  const ambientIntensity = (0.16 + daylightFactor * 0.78) * stormDim;

  // Interpolate sky colors
  let skyTopHex = 0x1d70b8;
  let skyHorizonHex = 0x9be2f5;
  if (isNight) {
    skyTopHex = 0x040b18;
    skyHorizonHex = 0x0b1d36;
  } else if (goldenFactor > 0.35) {
    skyTopHex = 0x264b82;
    skyHorizonHex = 0xf59e6c;
  } else if (weatherLevel === 'DANGEREUX') {
    skyTopHex = 0x1f2d3d;
    skyHorizonHex = 0x47596b;
  } else if (weatherLevel === 'DÉFAVORABLE') {
    skyTopHex = 0x3b5875;
    skyHorizonHex = 0x7e99b0;
  }

  const starOpacity = isNight ? (weatherLevel === 'DANGEREUX' ? 0.15 : 0.92) : 0;
  const harborLightsIntensity = isNight || goldenFactor > 0.45 ? 1.0 : 0.0;

  return {
    phaseLabel,
    isNight,
    sunElevationRad,
    sunAzimuthRad,
    sunIntensity,
    ambientIntensity,
    skyTopHex,
    skyHorizonHex,
    fogHex: skyHorizonHex,
    starOpacity,
    harborLightsIntensity,
  };
}
