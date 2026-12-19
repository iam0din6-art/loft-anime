import nextVitals from 'eslint-config-next/core-web-vitals';

const config = [
  ...nextVitals,
  {
    rules: {
      'react-hooks/preserve-manual-memoization': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off'
    }
  },
  {
    ignores: [
      '.open-next/**',
      '.wrangler/**',
      'android/**',
      'capacitor-www/**',
      'dist-apk/**',
      'dist-desktop/**',
      '.desktop-shell/**',
      'twa-manifest.resolved.json'
    ]
  }
];

export default config;
