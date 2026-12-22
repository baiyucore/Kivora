const fs = require('fs');
const path = require('path');

const DEV = require('../config/vite.dev.js').server.origin;

// cwd 内走 /app/pages/...；cwd 外（npm link 的 kivora）走 /@fs + 绝对路径
function toEntryModulePath(file) {
	const relativePath = path.relative(process.cwd(), file).split(path.sep).join('/');
	if (relativePath.startsWith('..')) {
		return `/@fs${path.resolve(file).split(path.sep).join('/')}`;
	}
	return `/${relativePath}`;
}

function injectDevScripts(template, entryFile) {
	const entryModulePath = toEntryModulePath(entryFile);
	const scripts = [
		`<script type="module" src="${DEV}/@vite/client"></script>`,
		`<script type="module" src="${DEV}${entryModulePath}"></script>`,
	].join('\n');

	if (template.includes('</body>')) {
		return template.replace('</body>', `${scripts}\n</body>`);
	}
	return `${template}\n${scripts}\n`;
}

function findEntryChunk(bundle, entryName, entryFile) {
	const normalizedEntry = String(entryFile || '').split(path.sep).join('/');
	return Object.values(bundle).find(item => {
		if (!item || item.type !== 'chunk' || !item.isEntry) {
			return false;
		}
		if (item.name === entryName) {
			return true;
		}
		const facade = String(item.facadeModuleId || '').split(path.sep).join('/');
		return facade === normalizedEntry;
	});
}

function collectJsChunks(bundle, chunk, seen = new Set()) {
	const chunks = [];
	(chunk.imports || []).forEach(file => {
		const importee = bundle[file];
		if (importee && importee.type === 'chunk' && !seen.has(file)) {
			seen.add(file);
			chunks.push(...collectJsChunks(bundle, importee, seen));
			chunks.push(importee);
		}
	});
	return chunks;
}

function collectCssFiles(bundle, chunk, seenChunks = new Set(), seenCss = new Set()) {
	if (seenChunks.has(chunk.fileName)) {
		return [];
	}
	seenChunks.add(chunk.fileName);
	const files = [];
	(chunk.imports || []).forEach(file => {
		const importee = bundle[file];
		if (importee && importee.type === 'chunk') {
			files.push(...collectCssFiles(bundle, importee, seenChunks, seenCss));
		}
	});
	const importedCss = chunk.viteMetadata && chunk.viteMetadata.importedCss;
	if (importedCss) {
		importedCss.forEach(file => {
			if (!seenCss.has(file) && bundle[file]) {
				seenCss.add(file);
				files.push(file);
			}
		});
	}
	return files;
}

function injectProdAssets(template, publicPath, cssFiles, jsChunks) {
	let html = template;
	if (cssFiles.length) {
		const links = cssFiles.map(file => {
			return `<link rel="stylesheet" href="${publicPath}/${file}">`;
		}).join('\n');
		html = html.includes('</head>')
			? html.replace('</head>', `${links}\n</head>`)
			: `${links}\n${html}`;
	}
	if (jsChunks.length) {
		const scripts = jsChunks.map(chunk => {
			return `<script type="module" src="${publicPath}/${chunk.fileName}" crossorigin></script>`;
		}).join('\n');
		html = html.includes('</body>')
			? html.replace('</body>', `${scripts}\n</body>`)
			: `${html}\n${scripts}\n`;
	}
	return html;
}

module.exports = function kivoraTplPlugin() {
	return {
		name: 'kivora-tpl-plugin',
		configureServer() {
			// 钩子执行时再读，避免和 vite.base.js 的 plugins 注册形成循环依赖
			const { allEntries } = require('../config/vite.base.js');
			const templatePath = path.resolve(__dirname, '../../view/entry.tpl');
			const template = fs.readFileSync(templatePath, 'utf-8');
			const distDir = path.resolve(process.cwd(), './app/public/dist');

			fs.mkdirSync(distDir, { recursive: true });

			Object.keys(allEntries).forEach(entryName => {
				const entryFile = allEntries[entryName];
				const tpl = injectDevScripts(template, entryFile);
				fs.writeFileSync(path.resolve(distDir, `${entryName}.tpl`), tpl);
			});

			return;
		},
		generateBundle: {
			// 排在 vite:css-post 之后，这时 pure CSS chunk 已合并，文件名与最终产物一致
			order: 'post',
			handler(options, bundle) {
				const { allEntries } = require('../config/vite.base.js');
				const templatePath = path.resolve(__dirname, '../../view/entry.tpl');
				const template = fs.readFileSync(templatePath, 'utf-8');
				const distDir = path.resolve(process.cwd(), './app/public/dist');
				const publicPath = '/dist/prod';

				fs.mkdirSync(distDir, { recursive: true });

				Object.keys(allEntries).forEach(entryName => {
					const entryChunk = findEntryChunk(bundle, entryName, allEntries[entryName]);
					const cssFiles = entryChunk ? collectCssFiles(bundle, entryChunk) : [];
					const jsChunks = entryChunk ? collectJsChunks(bundle, entryChunk) : [];
					if (entryChunk) {
						jsChunks.push(entryChunk);
					}
					const tpl = injectProdAssets(template, publicPath, cssFiles, jsChunks);
					fs.writeFileSync(path.resolve(distDir, `${entryName}.tpl`), tpl);
				});

				return;
			},
		},
	};
};
