module.exports = async () => {
	const { baseConfig } = require('./config/vite.base.js');
	const prodConfig = require('./config/vite.prod.js');
	const { build, mergeConfig } = await import('vite');

	const result = await build(mergeConfig(baseConfig, prodConfig));
	const outputs = Array.isArray(result) ? result : [result];
	outputs.forEach(item => {
		(item.output || []).forEach(file => {
			console.log(file.fileName);
		});
	});
};
