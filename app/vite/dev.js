module.exports = async () => {
	const { baseConfig } = require('./config/vite.base.js');
	const devConfig = require('./config/vite.dev.js');
	const { createServer, mergeConfig } = await import('vite');

	const server = await createServer(mergeConfig(baseConfig, devConfig));
	await server.listen();
	console.log(devConfig.server.origin);
};
