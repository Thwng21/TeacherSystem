import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { TimetableService } from './timetable.service';

const meta = { ip: '127.0.0.1', userAgent: 'jest' };
const teacher = { id: 'u1', teacherId: 't1', roles: ['TEACHER'] } as never;

function setup(rows: { id: string; status: string; startTime: string; endTime: string }[]) {
  const tx = { timetableEntry: { updateMany: jest.fn().mockResolvedValue({ count: rows.length }), deleteMany: jest.fn().mockResolvedValue({ count: rows.length }) } };
  const prisma = {
    timetableEntry: { findMany: jest.fn().mockResolvedValue(rows) },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const audit = { log: jest.fn() };
  const service = new TimetableService(prisma as never, {} as never, audit as never);
  return { service, prisma, tx, audit };
}

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const rows = [
  { id: A, status: 'SCHEDULED', startTime: '07:00', endTime: '07:45' },
  { id: B, status: 'RESCHEDULED', startTime: '07:50', endTime: '08:35' },
];

describe('TimetableService bulk', () => {
  it('only touches lessons owned by the teacher', async () => {
    const { service, prisma } = setup(rows);
    await service.bulkUpdate(teacher, { ids: [A, B, 'x'], color: '#1C7ED6' }, meta);
    expect(prisma.timetableEntry.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: [A, B, 'x'] }, teacherId: 't1' } }));
  });

  it('changes colours of all selected lessons (lower-cased) and resets with null', async () => {
    const { service, tx } = setup(rows);
    await service.bulkUpdate(teacher, { ids: [A, B], color: '#1C7ED6', labelColor: null }, meta);
    expect(tx.timetableEntry.updateMany).toHaveBeenCalledWith({ where: { id: { in: [A, B] } }, data: expect.objectContaining({ color: '#1c7ed6', labelColor: null, room: undefined }) });
  });

  it('does not change status of rescheduled-away lessons', async () => {
    const { service, tx } = setup(rows);
    const r = await service.bulkUpdate(teacher, { ids: [A, B], status: 'TAUGHT' }, meta);
    expect(tx.timetableEntry.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.timetableEntry.updateMany).toHaveBeenCalledWith({ where: { id: { in: [A] } }, data: { status: 'TAUGHT' } });
    expect(r.skippedStatus).toBe(1);
  });

  it('rejects an end time before the start time of any selected lesson', async () => {
    const { service } = setup(rows);
    await expect(service.bulkUpdate(teacher, { ids: [A, B], endTime: '07:40' }, meta)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deletes selected lessons and unlinks reschedule references first', async () => {
    const { service, tx, audit } = setup(rows);
    const r = await service.bulkRemove(teacher, { ids: [A, B] }, meta);
    expect(tx.timetableEntry.updateMany).toHaveBeenCalledWith({ where: { rescheduledFromId: { in: [A, B] } }, data: { rescheduledFromId: null } });
    expect(tx.timetableEntry.deleteMany).toHaveBeenCalledWith({ where: { id: { in: [A, B] } } });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'timetable.bulk_delete' }), tx);
    expect(r).toEqual({ deleted: 2 });
  });

  it('404 when none of the ids belong to the teacher; 403 for non-teachers', async () => {
    const { service } = setup([]);
    await expect(service.bulkRemove(teacher, { ids: [A] }, meta)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.bulkRemove({ id: 'adm', teacherId: null, roles: ['SYSTEM_ADMIN'] } as never, { ids: [A] }, meta)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
