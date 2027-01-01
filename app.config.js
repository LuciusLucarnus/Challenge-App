// Extends app.json. When EXPO_PREVIEW_HOST is set (for example in a hosted
// preview), Expo allows asset requests from that exact origin in dev mode.
module.exports = ({ config }) => {
  const previewHost = process.env.EXPO_PREVIEW_HOST;
  return {
    ...config,
    extra: {
      ...(config.extra ?? {}),
      ...(previewHost
        ? {
            router: {
              origin: `https://${previewHost}`,
              headOrigin: `https://${previewHost}`,
            },
          }
        : {}),
    },
  };
};
