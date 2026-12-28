const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// tasknote-release-signing';

const RELEASE_SIGNING_CONFIG = `        ${MARKER}
        release {
            if (System.getenv("TASKNOTE_KEYSTORE_FILE")) {
                storeFile file(System.getenv("TASKNOTE_KEYSTORE_FILE"))
                storePassword System.getenv("TASKNOTE_KEYSTORE_PASSWORD")
                keyAlias System.getenv("TASKNOTE_KEY_ALIAS")
                keyPassword System.getenv("TASKNOTE_KEY_PASSWORD")
            }
        }
`;

/**
 * 将正式 release 签名注入 Expo 生成的 android/app/build.gradle。
 * 正式发布流水线会设置 TASKNOTE_* 环境变量并校验 APK 证书；
 * 本地没有密钥时 release 会回退到 debug 签名，仅用于开发调试。
 */
module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error('withReleaseSigning 仅支持 Groovy build.gradle');
    }

    let contents = mod.modResults.contents;
    if (!contents.includes(MARKER)) {
      const signingConfigs = '    signingConfigs {\n';
      if (!contents.includes(signingConfigs)) {
        throw new Error('未找到 Expo 模板中的 signingConfigs 区块');
      }
      contents = contents.replace(signingConfigs, `${signingConfigs}${RELEASE_SIGNING_CONFIG}`);

      const releaseBlock = `        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
`;
      if (!contents.includes(releaseBlock)) {
        throw new Error('未找到 Expo 模板中的 release 签名配置');
      }
      contents = contents.replace(
        releaseBlock,
        releaseBlock.replace(
          '            signingConfig signingConfigs.debug\n',
          '            signingConfig System.getenv("TASKNOTE_KEYSTORE_FILE") ? signingConfigs.release : signingConfigs.debug\n'
        )
      );

      mod.modResults.contents = contents;
    }
    return mod;
  });
};
