const path = require('path');

module.exports = {
	server: {
		host: '0.0.0.0',
		// 9002 在本机被 Docker 转到 ClickHouse 原生端口，浏览器访问会拿到协议错误
		port: 9003,
		strictPort: true,
		cors: true,
		hmr: true,
		fs: {
			allow: [process.cwd(), path.resolve(__dirname, '../../..')],
		},
		origin: 'http://127.0.0.1:9003',
	},
};
