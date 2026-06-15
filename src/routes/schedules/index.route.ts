import { Router } from 'express';
import { Queue } from 'bullmq';
import { IScheduleRepository } from '../../repositories/schedule.repository';
import { ScheduleService } from '../../services/schedule.service';
import { ScheduleController } from '../../controllers/schedule.controller';

export function createScheduleRouter(taskQueue: Queue, repo?: IScheduleRepository): Router {
  const router = Router();
  const service = new ScheduleService(taskQueue, repo);
  const ctrl = new ScheduleController(service);

  router.post('/', ctrl.create.bind(ctrl));
  router.post('/push', ctrl.push.bind(ctrl));
  router.get('/', ctrl.list.bind(ctrl));
  router.get('/:id', ctrl.getById.bind(ctrl));
  router.patch('/:id/cancel', ctrl.cancel.bind(ctrl));

  return router;
}
