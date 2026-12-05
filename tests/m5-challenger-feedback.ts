/**
 * tests/m5-challenger-feedback.ts
 *
 * Milestone 5 Gate Empirical Adversarial Challenger Verification Harness 2
 * Focus: Auxiliary Feedback Components (EmptyState.tsx, LoadingSpinner.tsx, ErrorBoundary.tsx)
 *        Anti-Slop, Zero Tinted Circular Discs, Zero Glassmorphism/Shadows,
 *        WCAG AA Contrast Ratios (>= 4.5:1), Dynamic React Prop Pass-Through & Full Build Suite.
 *
 * Test Suites:
 * 1. Circular Tinted Icon Discs & Background Disc Audit (EmptyState, LoadingSpinner, ErrorBoundary)
 * 2. Glassmorphism & Drop Shadow Ban Audit (src/components/common/*)
 * 3. WCAG AA Text Contrast Ratio Verification (Light & Dark Canvas >= 4.5:1)
 * 4. Programmatic React Prop Pass-Through & Rendering Oracle (EmptyState, LoadingSpinner, ErrorBoundary)
 * 5. Anti-Slop, Typography & Button Geometry Invariants
 * 6. Full Application Toolchain & Build Verification (tsc, lint, test, build)
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

interface ChallengerResult {
  name: string;
  passed: boolean;
  totalChecks: number;
  failures: string[];
  notes?: string;
}

const suiteResults: ChallengerResult[] = [];

// Paths to auxiliary feedback components and styles
const emptyStatePath = path.resolve(process.cwd(), 'src/components/common/EmptyState.tsx');
const loadingSpinnerPath = path.resolve(process.cwd(), 'src/components/common/LoadingSpinner.tsx');
const errorBoundaryPath = path.resolve(process.cwd(), 'src/components/common/ErrorBoundary.tsx');
const dateRangeControlsPath = path.resolve(process.cwd(), 'src/components/common/DateRangeControls.tsx');
const indexCssPath = path.resolve(process.cwd(), 'src/index.css');

const emptyStateCode = fs.readFileSync(emptyStatePath, 'utf8');
const loadingSpinnerCode = fs.readFileSync(loadingSpinnerPath, 'utf8');
const errorBoundaryCode = fs.readFileSync(errorBoundaryPath, 'utf8');
const dateRangeControlsCode = fs.readFileSync(dateRangeControlsPath, 'utf8');
const indexCssCode = fs.readFileSync(indexCssPath, 'utf8');

const auxiliaryComponents = [
  { name: 'EmptyState.tsx', code: emptyStateCode, path: emptyStatePath },
  { name: 'LoadingSpinner.tsx', code: loadingSpinnerCode, path: loadingSpinnerPath },
  { name: 'ErrorBoundary.tsx', code: errorBoundaryCode, path: errorBoundaryPath },
];

const allCommonComponents = [
  ...auxiliaryComponents,
  { name: 'DateRangeControls.tsx', code: dateRangeControlsCode, path: dateRangeControlsPath },
];

// Helper to transpile TSX to executable CommonJS module
function evaluateTsxComponent<T = any>(sourceCode: string, exportName: string): T {
  const transpiled = ts.transpileModule(sourceCode, {
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });

  const moduleObj = { exports: {} as any };
  const fn = new Function('require', 'exports', 'module', 'React', transpiled.outputText);

  const mockRequire = (id: string) => {
    if (id === 'react') return React;
    if (id === 'lucide-react') {
      return {
        Activity: (props: any) => React.createElement('svg', { 'data-testid': 'activity-icon', ...props }),
        Loader2: (props: any) => React.createElement('svg', { 'data-testid': 'loader2-icon', ...props }),
        AlertTriangle: (props: any) => React.createElement('svg', { 'data-testid': 'alert-triangle-icon', ...props }),
        RefreshCw: (props: any) => React.createElement('svg', { 'data-testid': 'refresh-cw-icon', ...props }),
        Calendar: (props: any) => React.createElement('svg', { 'data-testid': 'calendar-icon', ...props }),
      };
    }
    return {};
  };

  fn(mockRequire, moduleObj.exports, moduleObj, React);
  return moduleObj.exports[exportName];
}

// =========================================================================
// Suite 1: Circular Tinted Icon Discs & Background Disc Audit
// =========================================================================
function challengeCircularTintedDiscs(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Circular Tinted Icon Discs & Background Disc Audit',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  // Explicit ban on circular tinted icon containers: rounded-full combined with bg-
  const discPattern1 = /rounded-full[^\n]*\bbg-[^\n"']+/i;
  const discPattern2 = /\bbg-[^\n"']+[^\n]*rounded-full/i;

  for (const { name, code } of auxiliaryComponents) {
    result.totalChecks++;
    if (discPattern1.test(code) || discPattern2.test(code)) {
      result.failures.push(`${name} contains banned circular tinted icon disc pattern (rounded-full + bg-)`);
    }

    // Check specific legacy tells that were previously removed
    result.totalChecks++;
    if (code.includes('bg-[#111111]/5') || code.includes('bg-white/10')) {
      result.failures.push(`${name} contains legacy tinted disc background "bg-[#111111]/5" or "bg-white/10"`);
    }

    result.totalChecks++;
    if (code.includes('bg-rose-500/10')) {
      result.failures.push(`${name} contains legacy tinted disc background "bg-rose-500/10"`);
    }

    // Verify stroke width on icons is standard editorial hairline stroke-[1.5]
    result.totalChecks++;
    if (name !== 'DateRangeControls.tsx') {
      if (!code.includes('stroke-[1.5]')) {
        result.failures.push(`${name} missing standard editorial stroke-[1.5] on status icons`);
      }
    }
  }

  // Verify ErrorBoundary does not have circular wrapper around AlertTriangle
  result.totalChecks++;
  if (errorBoundaryCode.includes('rounded-full text-rose-500')) {
    result.failures.push('ErrorBoundary.tsx contains legacy circular tinted wrapper around AlertTriangle');
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? `0 circular tinted icon discs across EmptyState, LoadingSpinner, and ErrorBoundary.`
    : undefined;
  return result;
}

// =========================================================================
// Suite 2: Glassmorphism & Drop Shadow Ban Audit
// =========================================================================
function challengeGlassmorphismAndDropShadows(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Glassmorphism & Drop Shadow Ban Audit',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  const glassmorphismRegex = /\bbackdrop-blur(?:-[a-z0-9]+)?\b/g;
  const unmotivatedShadowRegex = /\bshadow-(?:sm|md|lg|xl|2xl)\b/g;

  for (const { name, code } of allCommonComponents) {
    // 1. Check for glassmorphism
    result.totalChecks++;
    const glassMatches = [...code.matchAll(glassmorphismRegex)];
    if (glassMatches.length > 0) {
      result.failures.push(
        `${name} contains ${glassMatches.length} occurrence(s) of glassmorphism (${glassMatches.map((m) => m[0]).join(', ')})`
      );
    }

    // 2. Check for drop shadows
    result.totalChecks++;
    const shadowMatches = [...code.matchAll(unmotivatedShadowRegex)];
    if (shadowMatches.length > 0) {
      result.failures.push(
        `${name} contains ${shadowMatches.length} occurrence(s) of unmotivated drop shadow (${shadowMatches.map((m) => m[0]).join(', ')})`
      );
    }
  }

  // 3. Verify ErrorBoundary explicitly specifies shadow-none on its card panel
  result.totalChecks++;
  if (!errorBoundaryCode.includes('shadow-none')) {
    result.failures.push('ErrorBoundary card container expected explicit "shadow-none" elevation neutralization');
  }

  // 4. Verify flat hairline border is used on ErrorBoundary panel
  result.totalChecks++;
  if (!errorBoundaryCode.includes('border-hairline')) {
    result.failures.push('ErrorBoundary card container missing "border-hairline" token');
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? `0 backdrop-blur and 0 drop shadows across all auxiliary components in src/components/common/.`
    : undefined;
  return result;
}

// =========================================================================
// Suite 3: WCAG AA Text Contrast Ratio Verification
// =========================================================================
function challengeWcagContrastRatios(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'WCAG AA Text Contrast Ratio Verification',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  // WCAG 2.1 relative luminance calculation
  function channelLuminance(c: number): number {
    const srgb = c / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  }

  function hexToRgb(hex: string): [number, number, number] {
    const clean = hex.replace('#', '').trim();
    return [
      parseInt(clean.substring(0, 2), 16),
      parseInt(clean.substring(2, 4), 16),
      parseInt(clean.substring(4, 6), 16),
    ];
  }

  function relativeLuminance(hex: string): number {
    const [r, g, b] = hexToRgb(hex);
    return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
  }

  function contrastRatio(hex1: string, hex2: string): number {
    const l1 = relativeLuminance(hex1);
    const l2 = relativeLuminance(hex2);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  // Design tokens from src/index.css & DESIGN.md
  const lightTokens = {
    canvas: '#ffffff',
    surface: '#ffffff',
    surfaceSoft: '#f7f7f5',
    ink: '#000000',
    muted: '#595959',
    subtle: '#8c8c8c',
  };

  const darkTokens = {
    canvas: '#121212',
    surface: '#1E1E1E',
    surfaceSoft: '#161616',
    ink: '#ededed',
    muted: '#a3a3a3',
    subtle: '#737373',
  };

  // 1. Verify index.css defines these exact tokens
  result.totalChecks++;
  if (!indexCssCode.includes('--bg-canvas: #ffffff') || !indexCssCode.includes('--bg-canvas: #121212')) {
    result.failures.push('src/index.css missing canonical canvas color definitions (#ffffff / #121212)');
  }

  result.totalChecks++;
  if (!indexCssCode.includes('--text-muted: #595959') || !indexCssCode.includes('--text-muted: #a3a3a3')) {
    result.failures.push('src/index.css missing canonical text-muted color definitions (#595959 / #a3a3a3)');
  }

  // 2. Contrast check: Light Mode text-ink on canvas (Requirement: >= 4.5:1)
  result.totalChecks++;
  const inkLightRatio = contrastRatio(lightTokens.ink, lightTokens.canvas);
  if (inkLightRatio < 4.5) {
    result.failures.push(`Light text-ink on canvas ratio ${inkLightRatio.toFixed(2)}:1 fails WCAG AA (>= 4.5:1)`);
  }

  // 3. Contrast check: Light Mode text-muted on canvas (Requirement: >= 4.5:1)
  result.totalChecks++;
  const mutedLightRatio = contrastRatio(lightTokens.muted, lightTokens.canvas);
  if (mutedLightRatio < 4.5) {
    result.failures.push(`Light text-muted on canvas ratio ${mutedLightRatio.toFixed(2)}:1 fails WCAG AA (>= 4.5:1)`);
  }

  // 4. Contrast check: Light Mode text-muted on surfaceSoft (Requirement: >= 4.5:1)
  result.totalChecks++;
  const mutedLightSoftRatio = contrastRatio(lightTokens.muted, lightTokens.surfaceSoft);
  if (mutedLightSoftRatio < 4.5) {
    result.failures.push(`Light text-muted on surfaceSoft ratio ${mutedLightSoftRatio.toFixed(2)}:1 fails WCAG AA (>= 4.5:1)`);
  }

  // 5. Contrast check: Dark Mode text-ink on dark canvas (Requirement: >= 4.5:1)
  result.totalChecks++;
  const inkDarkRatio = contrastRatio(darkTokens.ink, darkTokens.canvas);
  if (inkDarkRatio < 4.5) {
    result.failures.push(`Dark text-ink on canvas ratio ${inkDarkRatio.toFixed(2)}:1 fails WCAG AA (>= 4.5:1)`);
  }

  // 6. Contrast check: Dark Mode text-muted on dark canvas (Requirement: >= 4.5:1)
  result.totalChecks++;
  const mutedDarkRatio = contrastRatio(darkTokens.muted, darkTokens.canvas);
  if (mutedDarkRatio < 4.5) {
    result.failures.push(`Dark text-muted on canvas ratio ${mutedDarkRatio.toFixed(2)}:1 fails WCAG AA (>= 4.5:1)`);
  }

  // 7. Contrast check: Dark Mode text-ink on dark surface #1E1E1E (Requirement: >= 4.5:1)
  result.totalChecks++;
  const inkDarkSurfaceRatio = contrastRatio(darkTokens.ink, darkTokens.surface);
  if (inkDarkSurfaceRatio < 4.5) {
    result.failures.push(`Dark text-ink on surface ratio ${inkDarkSurfaceRatio.toFixed(2)}:1 fails WCAG AA (>= 4.5:1)`);
  }

  // 8. Contrast check: Dark Mode text-muted on dark surface #1E1E1E (Requirement: >= 4.5:1)
  result.totalChecks++;
  const mutedDarkSurfaceRatio = contrastRatio(darkTokens.muted, darkTokens.surface);
  if (mutedDarkSurfaceRatio < 4.5) {
    result.failures.push(`Dark text-muted on surface ratio ${mutedDarkSurfaceRatio.toFixed(2)}:1 fails WCAG AA (>= 4.5:1)`);
  }

  // 9. Contrast check: Dark Mode text-muted on dark surface-soft #161616 (Requirement: >= 4.5:1)
  result.totalChecks++;
  const mutedDarkSoftRatio = contrastRatio(darkTokens.muted, darkTokens.surfaceSoft);
  if (mutedDarkSoftRatio < 4.5) {
    result.failures.push(`Dark text-muted on surfaceSoft ratio ${mutedDarkSoftRatio.toFixed(2)}:1 fails WCAG AA (>= 4.5:1)`);
  }

  // 10. Contrast check: ErrorBoundary CTA button (Light: #ffffff on #000000; Dark: #000000 on #ffffff)
  result.totalChecks++;
  const buttonRatio = contrastRatio('#ffffff', '#000000');
  if (buttonRatio < 4.5) {
    result.failures.push(`Button CTA contrast ratio ${buttonRatio.toFixed(2)}:1 fails WCAG AA`);
  }

  // 11. Verify that auxiliary components exclusively utilize conforming tokens and NOT text-subtle
  const allowedTextRoles = ['text-ink', 'text-muted', 'text-white', 'text-black', 'dark:text-black', 'dark:text-white'];
  for (const { name, code } of auxiliaryComponents) {
    result.totalChecks++;
    if (code.includes('text-subtle')) {
      result.failures.push(`${name} contains "text-subtle" which has insufficient contrast (< 4.5:1) for body/status text`);
    }

    result.totalChecks++;
    const textClassMatches = [...code.matchAll(/\btext-(?!xs\b|sm\b|base\b|lg\b|xl\b|center\b|left\b|right\b)([a-z0-9\-/\]#]+)/g)];
    for (const match of textClassMatches) {
      const fullClass = `text-${match[1]}`;
      if (!allowedTextRoles.some((role) => role.includes(match[1])) && match[1] !== 'ink' && match[1] !== 'muted') {
        result.failures.push(`${name} contains unverified non-canonical text color class "${fullClass}"`);
      }
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? `All text tokens strictly exceed WCAG AA: ink/canvas: ${inkLightRatio.toFixed(1)}:1 (light), ${inkDarkRatio.toFixed(1)}:1 (dark); muted/canvas: ${mutedLightRatio.toFixed(1)}:1 (light), ${mutedDarkRatio.toFixed(1)}:1 (dark); muted/surface: ${mutedDarkSurfaceRatio.toFixed(1)}:1 (dark surface).`
    : undefined;
  return result;
}

// =========================================================================
// Suite 4: Programmatic React Prop Pass-Through & Rendering Oracle
// =========================================================================
function challengePropPassThroughAndRendering(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Programmatic React Prop Pass-Through & Rendering Oracle',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  try {
    const EmptyState = evaluateTsxComponent(emptyStateCode, 'EmptyState');
    const LoadingSpinner = evaluateTsxComponent(loadingSpinnerCode, 'LoadingSpinner');
    const ErrorBoundary = evaluateTsxComponent(errorBoundaryCode, 'ErrorBoundary');

    // -----------------------------------------------------------------------
    // A. EmptyState Prop Testing
    // -----------------------------------------------------------------------

    // 1. Default props
    result.totalChecks++;
    const defaultEmptyHtml = renderToStaticMarkup(React.createElement(EmptyState));
    if (!defaultEmptyHtml.includes('데이터가 없습니다.')) {
      result.failures.push('EmptyState default render missing default title "데이터가 없습니다."');
    }
    if (!defaultEmptyHtml.includes('py-16')) {
      result.failures.push('EmptyState default render missing default className "py-16"');
    }
    if (!defaultEmptyHtml.includes('data-testid="activity-icon"')) {
      result.failures.push('EmptyState default render missing default Activity icon');
    }

    // 2. Custom title & description
    result.totalChecks++;
    const customTitleDescHtml = renderToStaticMarkup(
      React.createElement(EmptyState, {
        title: '커스텀 빈 상태 제목',
        description: '요청하신 기간의 거시지표 내역이 존재하지 않습니다.',
      })
    );
    if (!customTitleDescHtml.includes('커스텀 빈 상태 제목')) {
      result.failures.push('EmptyState custom title not rendered correctly in output HTML');
    }
    if (!customTitleDescHtml.includes('요청하신 기간의 거시지표 내역이 존재하지 않습니다.')) {
      result.failures.push('EmptyState custom description not rendered correctly in output HTML');
    }
    if (!customTitleDescHtml.includes('text-xs text-muted mt-1 font-mono')) {
      result.failures.push('EmptyState description element missing expected classes "text-xs text-muted mt-1 font-mono"');
    }

    // 3. Custom className pass-through
    result.totalChecks++;
    const customClassHtml = renderToStaticMarkup(
      React.createElement(EmptyState, {
        className: 'h-64 border-t border-hairline py-8',
      })
    );
    if (!customClassHtml.includes('h-64 border-t border-hairline py-8')) {
      result.failures.push('EmptyState custom className not passed through to root element');
    }

    // 4. Custom icon replacement
    result.totalChecks++;
    const customIconNode = React.createElement('span', { 'data-testid': 'custom-injected-icon' }, 'ICON');
    const customIconHtml = renderToStaticMarkup(
      React.createElement(EmptyState, {
        icon: customIconNode,
      })
    );
    if (!customIconHtml.includes('data-testid="custom-injected-icon"')) {
      result.failures.push('EmptyState custom icon not rendered when icon prop is provided');
    }
    if (customIconHtml.includes('data-testid="activity-icon"')) {
      result.failures.push('EmptyState default Activity icon still rendered when custom icon is provided');
    }

    // 5. Icon wrapper neutrality: ensure custom icon is wrapped without circular background
    result.totalChecks++;
    if (customIconHtml.includes('rounded-full') || customIconHtml.includes('bg-')) {
      result.failures.push('EmptyState custom icon container has non-neutral background or rounded-full styling');
    }

    // 6. Edge cases: empty string title & description
    result.totalChecks++;
    const emptyStringsHtml = renderToStaticMarkup(
      React.createElement(EmptyState, {
        title: '',
        description: '',
      })
    );
    if (emptyStringsHtml.includes('undefined') || emptyStringsHtml.includes('null')) {
      result.failures.push('EmptyState renders "undefined" or "null" when empty string props are provided');
    }

    // 7. Special character & ticker symbols
    result.totalChecks++;
    const specialCharsHtml = renderToStaticMarkup(
      React.createElement(EmptyState, {
        title: '삼성전자 (005930) <KRX> & US/KRW',
        description: '100% & <2Y> span: no data found',
      })
    );
    if (!specialCharsHtml.includes('삼성전자 (005930) &lt;KRX&gt; &amp; US/KRW')) {
      result.failures.push('EmptyState failed to safely render special characters and angle brackets');
    }

    // 8. Long text stress test
    result.totalChecks++;
    const longTitle = 'A'.repeat(300);
    const longDesc = 'B'.repeat(500);
    const longTextHtml = renderToStaticMarkup(
      React.createElement(EmptyState, {
        title: longTitle,
        description: longDesc,
      })
    );
    if (!longTextHtml.includes(longTitle) || !longTextHtml.includes(longDesc)) {
      result.failures.push('EmptyState failed to render long text without truncation or corruption');
    }

    // -----------------------------------------------------------------------
    // B. LoadingSpinner Prop Testing
    // -----------------------------------------------------------------------

    // 1. Default props
    result.totalChecks++;
    const defaultSpinnerHtml = renderToStaticMarkup(React.createElement(LoadingSpinner));
    if (!defaultSpinnerHtml.includes('데이터를 가져오는 중입니다...')) {
      result.failures.push('LoadingSpinner default render missing default message "데이터를 가져오는 중입니다..."');
    }
    if (!defaultSpinnerHtml.includes('py-20')) {
      result.failures.push('LoadingSpinner default render missing default className "py-20"');
    }
    if (!defaultSpinnerHtml.includes('data-testid="loader2-icon"')) {
      result.failures.push('LoadingSpinner default render missing Loader2 icon');
    }
    if (!defaultSpinnerHtml.includes('animate-spin text-ink mb-3 stroke-[1.5]')) {
      result.failures.push('LoadingSpinner icon missing expected spin animation or token classes');
    }

    // 2. Custom message pass-through
    result.totalChecks++;
    const customMessageHtml = renderToStaticMarkup(
      React.createElement(LoadingSpinner, {
        message: '1일 장중 실시간 수급을 집계하는 중입니다...',
      })
    );
    if (!customMessageHtml.includes('1일 장중 실시간 수급을 집계하는 중입니다...')) {
      result.failures.push('LoadingSpinner custom message not rendered in output HTML');
    }
    if (!customMessageHtml.includes('text-xs sm:text-sm font-medium tracking-tight text-muted')) {
      result.failures.push('LoadingSpinner message paragraph missing expected typography classes');
    }

    // 3. Custom className pass-through
    result.totalChecks++;
    const customSpinnerClassHtml = renderToStaticMarkup(
      React.createElement(LoadingSpinner, {
        className: 'min-h-[400px] bg-surface',
      })
    );
    if (!customSpinnerClassHtml.includes('min-h-[400px] bg-surface')) {
      result.failures.push('LoadingSpinner custom className not passed through to root element');
    }

    // 4. Edge cases: empty message
    result.totalChecks++;
    const emptySpinnerHtml = renderToStaticMarkup(
      React.createElement(LoadingSpinner, {
        message: '',
      })
    );
    if (emptySpinnerHtml.includes('undefined') || emptySpinnerHtml.includes('null')) {
      result.failures.push('LoadingSpinner renders "undefined" or "null" when empty string message is provided');
    }

    // -----------------------------------------------------------------------
    // C. ErrorBoundary Dynamic State Testing
    // -----------------------------------------------------------------------

    // 1. Normal render when hasError = false
    result.totalChecks++;
    const normalBoundaryHtml = renderToStaticMarkup(
      React.createElement(ErrorBoundary, null, React.createElement('div', { id: 'child-content' }, '정상 렌더링'))
    );
    if (!normalBoundaryHtml.includes('id="child-content"') || !normalBoundaryHtml.includes('정상 렌더링')) {
      result.failures.push('ErrorBoundary failed to render children when hasError is false');
    }

    // 2. Static getDerivedStateFromError lifecycle method
    result.totalChecks++;
    const testErr = new Error('Static derived test');
    const derivedState = ErrorBoundary.getDerivedStateFromError(testErr);
    if (!derivedState.hasError || derivedState.error !== testErr) {
      result.failures.push('ErrorBoundary.getDerivedStateFromError did not return expected state { hasError: true, error }');
    }

    // 3. Custom fallback render when hasError = true
    result.totalChecks++;
    const customFallbackNode = React.createElement('div', { 'data-testid': 'custom-fallback' }, '대체 UI');
    const boundaryWithFallback = new ErrorBoundary({ children: null, fallback: customFallbackNode });
    boundaryWithFallback.state = { hasError: true, error: new Error('치명적 에러') };
    const fallbackRenderVNode = boundaryWithFallback.render();
    const fallbackRenderHtml = renderToStaticMarkup(fallbackRenderVNode);
    if (!fallbackRenderHtml.includes('data-testid="custom-fallback"') || !fallbackRenderHtml.includes('대체 UI')) {
      result.failures.push('ErrorBoundary failed to render custom fallback when hasError is true');
    }

    // 4. Default error card render when hasError = true and no fallback
    result.totalChecks++;
    const boundaryDefault = new ErrorBoundary({ children: null });
    boundaryDefault.state = { hasError: true, error: new Error('Network timeout connecting to KRX endpoint') };
    const errorCardVNode = boundaryDefault.render();
    const errorCardHtml = renderToStaticMarkup(errorCardVNode);

    if (!errorCardHtml.includes('화면을 불러오는 중 오류가 발생했습니다')) {
      result.failures.push('ErrorBoundary default error card missing title "화면을 불러오는 중 오류가 발생했습니다"');
    }
    if (!errorCardHtml.includes('Network timeout connecting to KRX endpoint')) {
      result.failures.push('ErrorBoundary default error card missing error.message');
    }
    if (!errorCardHtml.includes('data-testid="alert-triangle-icon"')) {
      result.failures.push('ErrorBoundary default error card missing AlertTriangle icon');
    }
    if (!errorCardHtml.includes('data-testid="refresh-cw-icon"')) {
      result.failures.push('ErrorBoundary default error card missing RefreshCw reset button icon');
    }
    if (!errorCardHtml.includes('새로고침')) {
      result.failures.push('ErrorBoundary default error card missing "새로고침" button label');
    }
    if (!errorCardHtml.includes('rounded-pill bg-black text-white')) {
      result.failures.push('ErrorBoundary reset CTA missing editorial 50px pill styling ("rounded-pill bg-black text-white")');
    }

    // 5. Default error card fallback message when error object is null
    result.totalChecks++;
    const boundaryNullError = new ErrorBoundary({ children: null });
    boundaryNullError.state = { hasError: true, error: null };
    const nullErrorVNode = boundaryNullError.render();
    const nullErrorHtml = renderToStaticMarkup(nullErrorVNode);
    if (!nullErrorHtml.includes('예기치 않은 문제가 발생했습니다. 페이지를 새로고침해 주세요.')) {
      result.failures.push('ErrorBoundary missing safe fallback error message when error is null');
    }
  } catch (err: any) {
    result.failures.push(`Dynamic React prop pass-through execution failed: ${err.message}`);
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? 'All props for EmptyState, LoadingSpinner, and ErrorBoundary dynamically verified via React DOM rendering.'
    : undefined;
  return result;
}

// =========================================================================
// Suite 5: Anti-Slop, Typography & Button Geometry Invariants
// =========================================================================
function challengeAntiSlopAndTypographyInvariants(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Anti-Slop, Typography & Button Geometry Invariants',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;

  // 1. Emoji elimination
  for (const { name, code } of auxiliaryComponents) {
    result.totalChecks++;
    const emojis = [...code.matchAll(emojiRegex)];
    if (emojis.length > 0) {
      result.failures.push(`${name} contains decorative emoji: ${emojis.map((m) => m[0]).join(', ')}`);
    }
  }

  // 2. Strict typography tokens in EmptyState
  result.totalChecks++;
  if (!emptyStateCode.includes('text-sm font-medium text-ink tracking-tight')) {
    result.failures.push('EmptyState title does not conform to typography hierarchy: expected "text-sm font-medium text-ink tracking-tight"');
  }

  // 3. Strict typography tokens in LoadingSpinner
  result.totalChecks++;
  if (!loadingSpinnerCode.includes('text-xs sm:text-sm font-medium tracking-tight text-muted')) {
    result.failures.push('LoadingSpinner message does not conform to typography hierarchy: expected "text-xs sm:text-sm font-medium tracking-tight text-muted"');
  }

  // 4. Strict typography tokens in ErrorBoundary
  result.totalChecks++;
  if (!errorBoundaryCode.includes('text-base font-medium text-ink mb-1')) {
    result.failures.push('ErrorBoundary heading does not conform to typography hierarchy: expected "text-base font-medium text-ink mb-1"');
  }
  result.totalChecks++;
  if (!errorBoundaryCode.includes('text-xs text-muted mb-5 font-mono max-w-xs break-words')) {
    result.failures.push('ErrorBoundary message does not conform to typography hierarchy: expected "text-xs text-muted mb-5 font-mono max-w-xs break-words"');
  }

  // 5. Button silhouette invariant in ErrorBoundary: pill silhouette
  result.totalChecks++;
  if (!errorBoundaryCode.includes('rounded-pill')) {
    result.failures.push('ErrorBoundary CTA button violates DESIGN.md pill invariant: missing "rounded-pill"');
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? 'Verified 0 emoji, strict typography hierarchy, and canonical 50px pill button silhouettes.'
    : undefined;
  return result;
}

// =========================================================================
// Suite 6: Full Application Toolchain & Build Verification
// =========================================================================
function challengeApplicationBuildAndToolchain(): ChallengerResult {
  const result: ChallengerResult = {
    name: 'Full Application Toolchain & Build Verification',
    passed: true,
    totalChecks: 0,
    failures: [],
  };

  const commands = [
    { name: 'TypeScript Typecheck', cmd: 'npx tsc -b' },
    { name: 'Oxlint Code Quality', cmd: 'npm run lint' },
    { name: 'Full E2E Test Suite', cmd: 'npm test' },
    { name: 'Production Build (Vite & Rollup)', cmd: 'npm run build' },
  ];

  for (const { name, cmd } of commands) {
    result.totalChecks++;
    try {
      execSync(cmd, { stdio: 'pipe', encoding: 'utf8', cwd: process.cwd() });
    } catch (err: any) {
      result.failures.push(`${name} failed: command "${cmd}" exited with error: ${err.message}`);
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? 'All toolchain checks (tsc, lint, test, build) completed with exit code 0.'
    : undefined;
  return result;
}

// =========================================================================
// Runner Execution
// =========================================================================
suiteResults.push(challengeCircularTintedDiscs());
suiteResults.push(challengeGlassmorphismAndDropShadows());
suiteResults.push(challengeWcagContrastRatios());
suiteResults.push(challengePropPassThroughAndRendering());
suiteResults.push(challengeAntiSlopAndTypographyInvariants());
suiteResults.push(challengeApplicationBuildAndToolchain());

let totalChecks = 0;
let totalFailures = 0;
let allPassed = true;

console.log('===================================================================');
console.log('  Milestone 5 Gate: Empirical Adversarial Challenger Test Suite 2');
console.log('  Auxiliary Feedback Components & Full Application Integrity Gate');
console.log('===================================================================\n');

for (const suite of suiteResults) {
  totalChecks += suite.totalChecks;
  if (suite.passed) {
    console.log(`✓ [PASS] [${suite.name}] (${suite.totalChecks} checks)`);
    if (suite.notes) {
      console.log(`         Note: ${suite.notes}`);
    }
  } else {
    allPassed = false;
    totalFailures += suite.failures.length;
    console.log(`✗ [FAIL] [${suite.name}] (${suite.totalChecks} checks)`);
    for (const f of suite.failures) {
      console.log(`         Failure: ${f}`);
    }
  }
}

console.log('\n-------------------------------------------------------------------');
console.log(`Total Challenger Suites:      ${suiteResults.length}`);
console.log(`Total Adversarial Checks:     ${totalChecks}`);
console.log(`Total Failures:               ${totalFailures}`);
console.log(`Overall Challenger Verdict:   ${allPassed ? 'CONFIRMED' : 'DISPROVED'}`);
console.log('-------------------------------------------------------------------\n');

if (!allPassed) {
  process.exit(1);
}
