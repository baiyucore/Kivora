import { Controller, Get, Query } from '@nestjs/common';
import { BaseController } from '../../common/base/base.controller';
import { GetListDto } from './dto/get-list.dto';
import { GetProjectDto } from './dto/get-project.dto';
import { ProjectService } from './project.service';

@Controller('api/project')
export class ProjectController extends BaseController {
  constructor(private readonly projectService: ProjectService) {
    super();
  }

  /**
   * 根据 proj_key 获取项目配置
   */
  @Get()
  get(@Query() query: GetProjectDto) {
    const projConfig = this.projectService.get(query.proj_key);

    if (!projConfig) {
      return this.fail('获取项目异常', 50000);
    }

    return this.success(projConfig);
  }

  /**
   * 获取当前 projectKey 对应模型下的项目列表（如果无 projKey，全量获取）
   */
  @Get('list')
  getList(@Query() query: GetListDto) {
    const projectList = this.projectService.getList({ projKey: query.proj_key });

    const dtoProjectList = projectList.map((item) => {
      const { modelKey, key, name, desc, homePage } = item;
      return { modelKey, key, name, desc, homePage };
    });

    return this.success(dtoProjectList);
  }

  /**
   * 获取所有模型与项目的结构化数据
   */
  @Get('model_list')
  async getModelList() {
    const modelList = await this.projectService.getModelList();

    const dtoModelList = modelList.reduce((preList, item) => {
      const { model, project } = item;

      const { key, name, desc } = model as { key: unknown; name: unknown; desc: unknown };
      const dtoModel = { key, name, desc };

      const dtoProject = Object.keys(project).reduce((preObj, projKey) => {
        const { key: projectKey, name: projectName, desc: projectDesc, homePage } = project[projKey];
        preObj[projKey] = { key: projectKey, name: projectName, desc: projectDesc, homePage };
        return preObj;
      }, {} as Record<string, { key: unknown; name: unknown; desc: unknown; homePage: unknown }>);

      preList.push({
        model: dtoModel,
        project: dtoProject,
      });

      return preList;
    }, [] as Array<{
      model: { key: unknown; name: unknown; desc: unknown };
      project: Record<string, { key: unknown; name: unknown; desc: unknown; homePage: unknown }>;
    }>);

    return this.success(dtoModelList);
  }
}
