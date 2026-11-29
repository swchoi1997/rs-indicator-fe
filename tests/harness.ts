/**
 * Opaque-Box E2E Test Suite - Core Harness & Assertions
 * rs-indicator-fe test infrastructure
 */

export interface TestResult {
  suite: string;
  name: string;
  passed: boolean;
  durationMs: number;
  error?: Error;
}

export interface SuiteSummary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  results: TestResult[];
}

type TestFn = () => void | Promise<void>;
type HookFn = () => void | Promise<void>;

let currentSuite = 'Default Suite';
const registeredSuites = new Map<string, { tests: { name: string; fn: TestFn }[]; befores: HookFn[]; afters: HookFn[] }>();

export function describe(name: string, fn: () => void) {
  const previousSuite = currentSuite;
  currentSuite = name;
  if (!registeredSuites.has(name)) {
    registeredSuites.set(name, { tests: [], befores: [], afters: [] });
  }
  fn();
  currentSuite = previousSuite;
}

export function it(name: string, fn: TestFn) {
  const suiteObj = registeredSuites.get(currentSuite) || { tests: [], befores: [], afters: [] };
  suiteObj.tests.push({ name, fn });
  registeredSuites.set(currentSuite, suiteObj);
}

export function beforeEach(fn: HookFn) {
  const suiteObj = registeredSuites.get(currentSuite);
  if (suiteObj) suiteObj.befores.push(fn);
}

export function afterEach(fn: HookFn) {
  const suiteObj = registeredSuites.get(currentSuite);
  if (suiteObj) suiteObj.afters.push(fn);
}

export function expect(actual: any) {
  return {
    toBe(expected: any) {
      if (actual !== expected) {
        throw new Error(`Expected ${JSON.stringify(actual)} to be ${JSON.stringify(expected)}`);
      }
    },
    toEqual(expected: any) {
      const a = JSON.stringify(actual);
      const b = JSON.stringify(expected);
      if (a !== b) {
        throw new Error(`Expected deep equality:\nActual:   ${a}\nExpected: ${b}`);
      }
    },
    toBeDefined() {
      if (actual === undefined) {
        throw new Error(`Expected value to be defined, got undefined`);
      }
    },
    toBeUndefined() {
      if (actual !== undefined) {
        throw new Error(`Expected undefined, got ${JSON.stringify(actual)}`);
      }
    },
    toBeNull() {
      if (actual !== null) {
        throw new Error(`Expected null, got ${JSON.stringify(actual)}`);
      }
    },
    toBeTruthy() {
      if (!actual) {
        throw new Error(`Expected truthy value, got ${JSON.stringify(actual)}`);
      }
    },
    toBeFalsy() {
      if (actual) {
        throw new Error(`Expected falsy value, got ${JSON.stringify(actual)}`);
      }
    },
    toContain(sub: string | any) {
      if (typeof actual === 'string') {
        if (!actual.includes(sub)) {
          throw new Error(`Expected string "${actual}" to contain "${sub}"`);
        }
      } else if (Array.isArray(actual)) {
        if (!actual.includes(sub)) {
          throw new Error(`Expected array ${JSON.stringify(actual)} to contain ${JSON.stringify(sub)}`);
        }
      } else {
        throw new Error(`toContain called on non-string / non-array: ${typeof actual}`);
      }
    },
    toMatch(regex: RegExp) {
      if (typeof actual !== 'string' || !regex.test(actual)) {
        throw new Error(`Expected "${actual}" to match regex ${regex}`);
      }
    },
    toBeGreaterThan(expected: number) {
      if (typeof actual !== 'number' || actual <= expected) {
        throw new Error(`Expected ${actual} to be greater than ${expected}`);
      }
    },
    toBeLessThan(expected: number) {
      if (typeof actual !== 'number' || actual >= expected) {
        throw new Error(`Expected ${actual} to be less than ${expected}`);
      }
    },
    toBeGreaterThanOrEqual(expected: number) {
      if (typeof actual !== 'number' || actual < expected) {
        throw new Error(`Expected ${actual} to be >= ${expected}`);
      }
    },
    toBeLessThanOrEqual(expected: number) {
      if (typeof actual !== 'number' || actual > expected) {
        throw new Error(`Expected ${actual} to be <= ${expected}`);
      }
    },
    toBeCloseTo(expected: number, precision = 2) {
      const diff = Math.abs(actual - expected);
      const tolerance = Math.pow(10, -precision) / 2;
      if (diff > tolerance) {
        throw new Error(`Expected ${actual} to be close to ${expected} (diff: ${diff}, tolerance: ${tolerance})`);
      }
    },
    toThrow(expectedMessage?: string | RegExp) {
      let threw = false;
      let caughtError: any = null;
      if (typeof actual !== 'function') {
        throw new Error(`toThrow called on non-function: ${typeof actual}`);
      }
      try {
        actual();
      } catch (err: any) {
        threw = true;
        caughtError = err;
      }
      if (!threw) {
        throw new Error(`Expected function to throw, but it returned normally.`);
      }
      if (expectedMessage) {
        const msg = caughtError?.message || String(caughtError);
        if (typeof expectedMessage === 'string' && !msg.includes(expectedMessage)) {
          throw new Error(`Expected thrown error message "${msg}" to contain "${expectedMessage}"`);
        } else if (expectedMessage instanceof RegExp && !expectedMessage.test(msg)) {
          throw new Error(`Expected thrown error message "${msg}" to match regex ${expectedMessage}`);
        }
      }
    },
    get not() {
      return {
        toBe(expected: any) {
          if (actual === expected) {
            throw new Error(`Expected ${JSON.stringify(actual)} NOT to be ${JSON.stringify(expected)}`);
          }
        },
        toEqual(expected: any) {
          if (JSON.stringify(actual) === JSON.stringify(expected)) {
            throw new Error(`Expected ${JSON.stringify(actual)} NOT to equal ${JSON.stringify(expected)}`);
          }
        },
        toBeNull() {
          if (actual === null) {
            throw new Error(`Expected value NOT to be null`);
          }
        },
        toBeUndefined() {
          if (actual === undefined) {
            throw new Error(`Expected value NOT to be undefined`);
          }
        },
        toBeDefined() {
          if (actual !== undefined) {
            throw new Error(`Expected value NOT to be defined`);
          }
        },
        toBeTruthy() {
          if (actual) {
            throw new Error(`Expected value NOT to be truthy`);
          }
        },
        toBeFalsy() {
          if (!actual) {
            throw new Error(`Expected value NOT to be falsy`);
          }
        },
        toContain(sub: string | any) {
          if (typeof actual === 'string' && actual.includes(sub)) {
            throw new Error(`Expected string "${actual}" NOT to contain "${sub}"`);
          } else if (Array.isArray(actual) && actual.includes(sub)) {
            throw new Error(`Expected array NOT to contain ${JSON.stringify(sub)}`);
          }
        },
      };
    },
  };
}

/**
 * Execute all registered test suites and return a structured summary.
 */
export async function runAllSuites(): Promise<SuiteSummary> {
  const summary: SuiteSummary = {
    total: 0,
    passed: 0,
    failed: 0,
    skipped: 0,
    durationMs: 0,
    results: [],
  };

  const startTime = Date.now();

  for (const [suiteName, { tests, befores, afters }] of registeredSuites.entries()) {
    for (const test of tests) {
      summary.total++;
      const testStart = Date.now();
      try {
        for (const b of befores) await b();
        await test.fn();
        for (const a of afters) await a();
        const durationMs = Date.now() - testStart;
        summary.passed++;
        summary.results.push({
          suite: suiteName,
          name: test.name,
          passed: true,
          durationMs,
        });
      } catch (err: any) {
        const durationMs = Date.now() - testStart;
        summary.failed++;
        summary.results.push({
          suite: suiteName,
          name: test.name,
          passed: false,
          durationMs,
          error: err,
        });
      }
    }
  }

  summary.durationMs = Date.now() - startTime;
  return summary;
}

export function clearSuites() {
  registeredSuites.clear();
}
