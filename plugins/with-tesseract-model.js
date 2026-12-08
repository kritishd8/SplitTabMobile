const fs = require('node:fs/promises');
const path = require('node:path');
const { withDangerousMod } = require('@expo/config-plugins');

module.exports = function withTesseractModel(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const source = path.join(projectRoot, 'assets', 'ocr', 'eng.traineddata');
      const targetDirectory = path.join(
        projectRoot,
        'android',
        'app',
        'src',
        'main',
        'assets',
        'tessdata',
      );
      await fs.mkdir(targetDirectory, { recursive: true });
      await fs.copyFile(source, path.join(targetDirectory, 'eng.traineddata'));
      return config;
    },
  ]);
};
