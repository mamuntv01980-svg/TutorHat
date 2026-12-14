import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      '.backup_pre_firebase/**',
      'data/**',
      '.firebase/**'
    ]
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
