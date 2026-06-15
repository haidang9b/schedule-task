import { Request, Response } from 'express';
import { ScheduleService } from '../services/schedule.service';
import { CreateTaskDto, PushTaskDto, TaskStatus } from '../types/task.types';

export class ScheduleController {
  constructor(private readonly service: ScheduleService) {}

  async create(req: Request, res: Response): Promise<void> {
    const dto = req.body as CreateTaskDto;
    const { task, created } = await this.service.createTask(dto, req.correlationId);
    res.status(created ? 201 : 200).json({ data: task });
  }

  async push(req: Request, res: Response): Promise<void> {
    const dto = req.body as PushTaskDto;
    const { task, created } = await this.service.pushTask(dto, req.correlationId);
    res.status(created ? 201 : 200).json({ data: task });
  }

  async list(req: Request, res: Response): Promise<void> {
    const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
    const status = req.query.status as TaskStatus | undefined;
    const result = await this.service.listTasks({ status, page, limit });
    res.json({ data: result });
  }

  async getById(req: Request, res: Response): Promise<void> {
    const task = await this.service.getTask(req.params.id);
    res.json({ data: task });
  }

  async cancel(req: Request, res: Response): Promise<void> {
    const action = (req.body as { action?: string })?.action;
    const task =
      action === 'pause'
        ? await this.service.pauseTask(req.params.id)
        : await this.service.cancelTask(req.params.id);
    res.json({ data: task });
  }
}
