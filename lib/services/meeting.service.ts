import { MeetingRepository } from '../db/repositories/meeting.repository';
import { Meeting, CreateMeetingInput, UpdateMeetingInput } from '../types/meeting.types';
import { NotFoundError } from '../utils/errors';

export class MeetingService {
    private meetingRepository: MeetingRepository;

    constructor() {
        this.meetingRepository = new MeetingRepository();
    }

    async createMeeting(input: CreateMeetingInput, organizerId: string): Promise<Meeting> {
        return this.meetingRepository.create(input, organizerId);
    }

    async getMeetingById(id: string): Promise<Meeting> {
        const meeting = await this.meetingRepository.findById(id);
        if (!meeting) {
            throw new NotFoundError('Meeting not found');
        }
        return meeting;
    }

    async getAllMeetings(page = 1, limit = 50): Promise<{ meetings: Meeting[]; total: number }> {
        const skip = (page - 1) * limit;
        const meetings = await this.meetingRepository.findAll({ skip, limit });
        return { meetings, total: meetings.length };
    }

    async updateMeeting(id: string, input: UpdateMeetingInput): Promise<Meeting> {
        const meeting = await this.meetingRepository.update(id, input);
        if (!meeting) {
            throw new NotFoundError('Meeting not found');
        }
        return meeting;
    }

    async deleteMeeting(id: string): Promise<void> {
        const deleted = await this.meetingRepository.delete(id);
        if (!deleted) {
            throw new NotFoundError('Meeting not found');
        }
    }
}
