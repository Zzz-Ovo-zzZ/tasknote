const appJson = require('./app.json');

// GitHub Pages 项目站点需要部署在 /<repo> 下；本地开发和 APK 构建不设置这个变量。
const webBasePath = process.env.EXPO_PUBLIC_WEB_BASE_PATH;

module.exports = {
  ...appJson.expo,
  experiments: {
    ...appJson.expo.experiments,
    ...(webBasePath ? { baseUrl: webBasePath } : {}),
  },
};
