// pdf-lib uses an old tslib whose ES-module wrapper breaks in the bundle ("Cannot destructure '__extends'").
// Point every `tslib` import at its plain CommonJS file instead.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (name === 'tslib') {
    return {
      type: 'sourceFile',
      filePath: require.resolve('tslib', { paths: [path.dirname(context.originModulePath), __dirname] }), // the CommonJS build
    };
  }
  return resolve ? resolve(context, name, platform) : context.resolveRequest(context, name, platform);
};

module.exports = config;
