const fs = require('fs');
const glob = require('glob');
const path = require('path');
const vue = require('@vitejs/plugin-vue');
const kivoraTplPlugin = require('../plugins/kivora-tpl-plugin');

// entryName = basename(file, '.js')，value = 绝对路径
function handleFile(file, entries = {}) {
	const entryName = path.basename(file, '.js');
	entries[entryName] = path.resolve(file);
}

// 扫描框架 pages 与业务 cwd/app/pages，merge 到 allEntries
function scanEntries() {
	const kivoraPageEntries = {};
	const businessPageEntries = {};

	// 框架
	const glob1 = path.resolve(__dirname, '../../pages/**/entry.*.js');
	glob.sync(glob1).forEach(file => {
		handleFile(file, kivoraPageEntries);
	});

	// 业务
	const glob2 = path.resolve(process.cwd(), './app/pages/**/entry.*.js');
	glob.sync(glob2).forEach(file => {
		handleFile(file, businessPageEntries);
	});

	return Object.assign({}, kivoraPageEntries, businessPageEntries);
}

const allEntries = scanEntries();

const baseConfig = {
	plugins: [vue(), kivoraTplPlugin()],
	// less-loader 默认 relativeUrls: true；less 自身默认 false
	css: {
		preprocessorOptions: {
			less: {
				relativeUrls: true,
			},
		},
	},
	build: {
		rollupOptions: {
			input: allEntries,
		},
	},
	resolve: {
		extensions: ['.js', '.vue', '.less', '.css'],
		dedupe: ['vue', 'element-plus'],
		alias: (() => {
			const aliasMap = {};
			const blankModulePath = path.resolve(__dirname, '../libs/blank.js');

			// dashboard 路由扩展配置
			const businessDashboardRouterConfig = path.resolve(process.cwd(), './app/pages/dashboard/router.js');
			aliasMap['$businessDashboardRouterConfig'] = fs.existsSync(businessDashboardRouterConfig) ? businessDashboardRouterConfig : blankModulePath;

			// schema-view component 扩展配置
			const businessComponentConfig = path.resolve(process.cwd(), './app/pages/dashboard/complex-view/schema-view/components/component-config.js');
			aliasMap['$businessComponentConfig'] = fs.existsSync(businessComponentConfig) ? businessComponentConfig : blankModulePath;

			// schema-from 扩展配置
			const businessFormItemConfig = path.resolve(process.cwd(), './app/pages/widgets/schema-form/form-item-config.js');
			aliasMap['$businessFormItemConfig'] = fs.existsSync(businessFormItemConfig) ? businessFormItemConfig : blankModulePath;

			// schema-search-bar 扩展配置
			const businessSearchItemConfig = path.resolve(process.cwd(), './app/pages/widgets/schema-search-bar/search-item-config.js');
			aliasMap['$businessSearchItemConfig'] = fs.existsSync(businessSearchItemConfig) ? businessSearchItemConfig : blankModulePath;

			// header-container 扩展配置
			const bussinessHeaderConfig = path.resolve(process.cwd(), './app/pages/widgets/header-container/header-config.js');
			aliasMap['$bussinessHeaderConfig'] = fs.existsSync(bussinessHeaderConfig) ? bussinessHeaderConfig : blankModulePath;

			return {
				vue: require.resolve('vue'),
				'@babel/runtime/helpers/toConsumableArray': require.resolve('@babel/runtime/helpers/toConsumableArray'),
				'@babel/runtime/helpers/defineProperty': require.resolve('@babel/runtime/helpers/defineProperty'),
				'@babel/runtime/helpers/asyncToGenerator': require.resolve('@babel/runtime/helpers/asyncToGenerator'),
				'@babel/runtime/regenerator': require.resolve('@babel/runtime/regenerator'),
				$kivoraPages: path.resolve(__dirname, '../../pages'),
				$kivoraCommon: path.resolve(__dirname, '../../pages/common'),
				$kivoraCurl: path.resolve(__dirname, '../../pages/common/curl.js'),
				$kivoraUtils: path.resolve(__dirname, '../../pages/common/utils.js'),
				$kivoraWidgets: path.resolve(__dirname, '../../pages/widgets'),
				$kivoraHeaderContainer: path.resolve(__dirname, '../../pages/widgets/header-container/header-container.vue'),
				$kivoraSiderContainer: path.resolve(__dirname, '../../pages/widgets/sider-container/sider-container.vue'),
				$kivoraSchemaTable: path.resolve(__dirname, '../../pages/widgets/schema-table/schema-table.vue'),
				$kivoraSchemaForm: path.resolve(__dirname, '../../pages/widgets/schema-form/schema-form.vue'),
				$kivoraSchemaSearchBar: path.resolve(__dirname, '../../pages/widgets/schema-search-bar/schema-search-bar.vue'),
				$kivoraStore: path.resolve(__dirname, '../../pages/store'),
				$kivoraBoot: path.resolve(__dirname, '../../pages/boot.js'),
				...aliasMap,
			};
		})(),
	},
};

module.exports = {
	allEntries,
	baseConfig,
};
