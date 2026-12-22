import { Injectable } from '@nestjs/common';
import { ModelEntry, ModelService } from './model.service';

@Injectable()
export class ProjectService {
  constructor(private readonly modelService: ModelService) {}

  /**
   * 根据 projKey 获取项目配置
   */
  get(projKey: string) {
    let projConfig: Record<string, unknown> | undefined;

    this.modelService.getAll().forEach((modelItem: ModelEntry) => {
      if (modelItem.project[projKey]) {
        projConfig = modelItem.project[projKey];
      }
    });

    return projConfig;
  }

  /**
   * 获取统一模型下的项目列表（如果无 projKey，取全量）
   */
  getList({ projKey }: { projKey?: string }) {
    return this.modelService.getAll().reduce((preList: Record<string, unknown>[], modelItem: ModelEntry) => {
      const { project } = modelItem;

      // 如果有传 projKey 则只去当前同模型下的项目，不传的情况下则取全量。
      if (projKey && !project[projKey]) {
        return preList;
      }

      for (const pKey in project) {
        preList.push(project[pKey]);
      }

      return preList;
    }, []);
  }

  /**
   * 获取所有模型与项目的结构化数据
   */
  async getModelList() {
    return this.modelService.getAll();
  }
}
