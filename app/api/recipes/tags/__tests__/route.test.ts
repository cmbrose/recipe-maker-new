import { DELETE } from '../route';
import { requireAuth } from '@/lib/utils/auth';
import { removeTag } from '@/lib/services/tag-service';
import { NextRequest, NextResponse } from 'next/server';

jest.mock('@/lib/utils/auth', () => ({ requireAuth: jest.fn() }));
jest.mock('@/lib/services/tag-service', () => ({ removeTag: jest.fn(), getTagNames: jest.fn(), ensureTags: jest.fn() }));

beforeEach(() => jest.resetAllMocks());
const request = () => new NextRequest('http://localhost/api/recipes/tags', { method: 'DELETE', body: JSON.stringify({ tag: 'dinner' }) });

it('requires authorization before deleting', async () => {
  jest.mocked(requireAuth).mockResolvedValue(NextResponse.json({}, { status: 401 }));
  expect((await DELETE(request())).status).toBe(401);
  expect(removeTag).not.toHaveBeenCalled();
});

it('deletes the exact supplied tag when authorized', async () => {
  jest.mocked(requireAuth).mockResolvedValue(null);
  expect((await DELETE(request())).status).toBe(200);
  expect(removeTag).toHaveBeenCalledWith('dinner');
});
