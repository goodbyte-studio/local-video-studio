/**
 * Authentic Manim rate functions ported from manim/utils/rate_functions.py.
 */

export type RateFunction = (t: number) => number;

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function unitInterval(fn: RateFunction): RateFunction {
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return fn(t);
  };
}

function zeroBounds(fn: RateFunction): RateFunction {
  return (t: number) => {
    if (t < 0 || t > 1) return 0;
    return fn(t);
  };
}

export const linear: RateFunction = unitInterval((t) => t);

export const smooth: RateFunction = unitInterval((t) => {
  const inflection = 10.0;
  const error = sigmoid(-inflection / 2);
  return Math.min(
    Math.max((sigmoid(inflection * (t - 0.5)) - error) / (1 - 2 * error), 0),
    1
  );
});

export const smoothstep: RateFunction = unitInterval((t) => 3 * t * t - 2 * t * t * t);

export const smootherstep: RateFunction = unitInterval(
  (t) => 6 * Math.pow(t, 5) - 15 * Math.pow(t, 4) + 10 * Math.pow(t, 3)
);

export const smoothererstep: RateFunction = unitInterval(
  (t) =>
    35 * Math.pow(t, 4) -
    84 * Math.pow(t, 5) +
    70 * Math.pow(t, 6) -
    20 * Math.pow(t, 7)
);

export const rush_into: RateFunction = unitInterval((t) => 2 * smooth(t / 2.0));

export const rush_from: RateFunction = unitInterval((t) => 2 * smooth(t / 2.0 + 0.5) - 1);

export const slow_into: RateFunction = unitInterval((t) =>
  Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)))
);

export const double_smooth: RateFunction = unitInterval((t) =>
  t < 0.5 ? 0.5 * smooth(2 * t) : 0.5 * (1 + smooth(2 * t - 1))
);

export const there_and_back: RateFunction = zeroBounds((t) => {
  const newT = t < 0.5 ? 2 * t : 2 * (1 - t);
  return smooth(newT);
});

export const there_and_back_with_pause: RateFunction = zeroBounds((t) => {
  const pauseRatio = 1 / 3;
  const a = 2.0 / (1.0 - pauseRatio);
  if (t < 0.5 - pauseRatio / 2) return smooth(a * t);
  if (t < 0.5 + pauseRatio / 2) return 1;
  return smooth(a - a * t);
});

export const running_start: RateFunction = unitInterval((t) => {
  const pullFactor = -0.5;
  const t2 = t * t;
  const t3 = t2 * t;
  const t4 = t3 * t;
  const t5 = t4 * t;
  const t6 = t5 * t;
  const mt = 1 - t;
  const mt2 = mt * mt;
  const mt3 = mt2 * mt;
  const mt4 = mt3 * mt;
  return (
    15 * t2 * mt4 * pullFactor +
    20 * t3 * mt3 * pullFactor +
    15 * t4 * mt2 +
    6 * t5 * mt +
    t6
  );
});

export const wiggle: RateFunction = zeroBounds(
  (t) => there_and_back(t) * Math.sin(2 * Math.PI * t)
);

export const ease_in_sine: RateFunction = unitInterval(
  (t) => 1 - Math.cos((t * Math.PI) / 2)
);

export const ease_out_sine: RateFunction = unitInterval((t) =>
  Math.sin((t * Math.PI) / 2)
);

export const ease_in_out_sine: RateFunction = unitInterval(
  (t) => -(Math.cos(Math.PI * t) - 1) / 2
);

export const ease_in_cubic: RateFunction = unitInterval((t) => t * t * t);

export const ease_out_cubic: RateFunction = unitInterval(
  (t) => 1 - Math.pow(1 - t, 3)
);

export const ease_in_out_cubic: RateFunction = unitInterval((t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
);

export const ease_out_back: RateFunction = unitInterval((t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
});

export const ease_out_elastic: RateFunction = unitInterval((t) => {
  const c4 = (2 * Math.PI) / 3;
  if (t === 0) return 0;
  if (t === 1) return 1;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
});

export const ease_out_bounce: RateFunction = unitInterval((t) => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) {
    const u = t - 1.5 / d1;
    return n1 * u * u + 0.75;
  }
  if (t < 2.5 / d1) {
    const u = t - 2.25 / d1;
    return n1 * u * u + 0.9375;
  }
  const u = t - 2.625 / d1;
  return n1 * u * u + 0.984375;
});

export interface RateFunctionInfo {
  id: RateFunctionName;
  label: string;
  category: 'Core' | 'Oscillating' | 'Standard Easing';
  description: string;
  fn: RateFunction;
}

export const RATE_FUNCTIONS = {
  smooth,
  linear,
  smoothstep,
  smootherstep,
  rush_into,
  rush_from,
  slow_into,
  double_smooth,
  there_and_back,
  there_and_back_with_pause,
  running_start,
  wiggle,
  ease_in_sine,
  ease_out_sine,
  ease_in_out_sine,
  ease_in_cubic,
  ease_out_cubic,
  ease_in_out_cubic,
  ease_out_back,
  ease_out_elastic,
  ease_out_bounce,
} as const;

export type RateFunctionName = keyof typeof RATE_FUNCTIONS;

export const RATE_FUNCTION_CATALOG: RateFunctionInfo[] = [
  { id: 'smooth', label: 'smooth', category: 'Core', description: 'Manim default sigmoid curve with zero velocity at endpoints.', fn: smooth },
  { id: 'linear', label: 'linear', category: 'Core', description: 'Constant velocity progression f(t) = t.', fn: linear },
  { id: 'smoothstep', label: 'smoothstep', category: 'Core', description: '1st-order Hermite polynomial 3t² − 2t³.', fn: smoothstep },
  { id: 'smootherstep', label: 'smootherstep', category: 'Core', description: '2nd-order polynomial with zero acceleration at endpoints.', fn: smootherstep },
  { id: 'rush_into', label: 'rush_into', category: 'Core', description: 'Accelerates smoothly into the target state.', fn: rush_into },
  { id: 'rush_from', label: 'rush_from', category: 'Core', description: 'Starts fast and decelerates gently to rest.', fn: rush_from },
  { id: 'slow_into', label: 'slow_into', category: 'Core', description: 'Circular deceleration profile √(1 − (1−t)²).', fn: slow_into },
  { id: 'double_smooth', label: 'double_smooth', category: 'Core', description: 'Two-stage smooth curve pausing briefly at midpoint.', fn: double_smooth },
  { id: 'running_start', label: 'running_start', category: 'Oscillating', description: 'Pulls back briefly before accelerating forward.', fn: running_start },
  { id: 'there_and_back', label: 'there_and_back', category: 'Oscillating', description: 'Advances to 1.0 at t=0.5 then returns cleanly to 0.', fn: there_and_back },
  { id: 'there_and_back_with_pause', label: 'there_and_back_with_pause', category: 'Oscillating', description: 'Holds at peak value for one-third of the duration.', fn: there_and_back_with_pause },
  { id: 'wiggle', label: 'wiggle', category: 'Oscillating', description: 'Damped sinusoidal oscillation around the origin.', fn: wiggle },
  { id: 'ease_in_sine', label: 'ease_in_sine', category: 'Standard Easing', description: 'Trigonometric ease-in starting softly from rest.', fn: ease_in_sine },
  { id: 'ease_out_sine', label: 'ease_out_sine', category: 'Standard Easing', description: 'Trigonometric ease-out landing gently.', fn: ease_out_sine },
  { id: 'ease_in_out_sine', label: 'ease_in_out_sine', category: 'Standard Easing', description: 'Symmetric sinusoidal acceleration and deceleration.', fn: ease_in_out_sine },
  { id: 'ease_in_out_cubic', label: 'ease_in_out_cubic', category: 'Standard Easing', description: 'Steep cubic S-curve transition.', fn: ease_in_out_cubic },
  { id: 'ease_out_back', label: 'ease_out_back', category: 'Standard Easing', description: 'Overshoots target slightly before settling.', fn: ease_out_back },
  { id: 'ease_out_elastic', label: 'ease_out_elastic', category: 'Standard Easing', description: 'Springy elastic oscillation settling at 1.0.', fn: ease_out_elastic },
  { id: 'ease_out_bounce', label: 'ease_out_bounce', category: 'Standard Easing', description: 'Rigid-body gravitational bounce decay.', fn: ease_out_bounce },
];

export function getRateFunction(name: string): RateFunction {
  const key = name.trim() as RateFunctionName;
  return RATE_FUNCTIONS[key] ?? smooth;
}
