const { getJestProjectsAsync } = require('@nx/jest');

module.exports = async () => ({
  projects: [
    ...(await getJestProjectsAsync()),
    '<rootDir>/apps/documentation',
    '<rootDir>/libs/crispr-forms',
    '<rootDir>/libs/core',
    '<rootDir>/libs/form-validation-handler',
    '<rootDir>/libs/interact',
    '<rootDir>/libs/ui-imports',
  ],
});
