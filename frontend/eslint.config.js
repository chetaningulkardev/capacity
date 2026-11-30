// @ts-check
const eslint = require('@eslint/js');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

/**
 * Lint rules for the Angular tier.
 *
 * Prettier already formats the code; this exists to catch the things formatting cannot —
 * unused code, unsafe casts, and Angular conventions such as component selector prefixes.
 * The two are kept separate on purpose so a formatting change never fails as a lint error.
 */
module.exports = tseslint.config(
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      ...tseslint.configs.recommended,
      ...angular.configs.tsRecommended
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'app', style: 'camelCase' }
      ],
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' }
      ],
      // The API returns shapes this code models explicitly; `any` here would defeat that.
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }
      ]
    }
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
    rules: {
      // Accessibility failures fail the build.
      //
      // These three were temporarily downgraded to warnings when the ruleset was
      // introduced and found 26 real defects at once — clickable elements keyboard users
      // could not reach, and labels bound to nothing. Failing the build then would have
      // meant either a pipeline nobody could merge past or, far more likely, someone
      // deleting the rules altogether. All 26 were fixed during the page-by-page UI work,
      // so the temporary exemption is over: a keyboard user losing access to a control is
      // a defect, and it should stop a merge like any other.
      //
      // They apply to inline templates as well as `.html` files, via the
      // `processInlineTemplates` processor configured above — which matters here, because
      // every component in this codebase declares its template inline.
      '@angular-eslint/template/click-events-have-key-events': 'error',
      '@angular-eslint/template/interactive-supports-focus': 'error',
      '@angular-eslint/template/label-has-associated-control': 'error'
    }
  }
);
