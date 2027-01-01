import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import run from './index.js'

describe('repairing a Takeout export', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('copies file with timestamp from JSON', async () => {
    await runTest(
      [
        { name: 'IMG_0001.jpg' },
        {
          name: 'IMG_0001.jpg.json',
          content: {
            title: 'IMG_0001.jpg',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
      ],
      [
        {
          name: 'IMG_0001.jpg',
          timestamp: 86400,
        },
      ],
    )
  })

  it('ignores extension casing', async () => {
    await runTest(
      [
        { name: 'IMG_0001.jpg' },
        {
          name: 'IMG_0001.JPG.json',
          content: {
            title: 'IMG_0001.JPG',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
      ],
      [
        {
          name: 'IMG_0001.JPG',
          timestamp: 86400,
        },
      ],
    )
  })

  it('copies non-image files', async () => {
    await runTest(
      [
        { name: 'IMG_0001.mp4' },
        {
          name: 'IMG_0001.mp4.json',
          content: {
            title: 'IMG_0001.mp4',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
      ],
      [
        {
          name: 'IMG_0001.mp4',
          timestamp: 86400,
        },
      ],
    )
  })

  it('prefers "-edited" version if available', async () => {
    await runTest(
      [
        {
          name: 'IMG_0001-edited.jpg',
          filesize: 10,
        },
        {
          name: 'IMG_0001.jpg',
          filesize: 20,
        },
        {
          name: 'IMG_0001.jpg.json',
          content: {
            title: 'IMG_0001.jpg',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
      ],
      [
        {
          name: 'IMG_0001.jpg',
          timestamp: 86400,
          filesize: 10,
        },
      ],
    )
  })

  it('retains non-image filenames', async () => {
    await runTest(
      [
        { name: 'IMG_0001.MOV.mp4' },
        {
          name: 'IMG_0001.MOV.json',
          content: {
            title: 'IMG_0001.MOV',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
      ],
      [
        {
          name: 'IMG_0001.MOV.mp4',
          timestamp: 86400,
        },
      ],
    )
  })

  it('handles duplicate extensions in filename', async () => {
    await runTest(
      [
        { name: 'IMG_0001.JPG.jpeg' },
        {
          name: 'IMG_0001.JPG.json',
          content: {
            title: 'IMG_0001.JPG',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
      ],
      [
        {
          name: 'IMG_0001.JPG',
          timestamp: 86400,
        },
      ],
    )
  })

  it('handles special characters in filename', async () => {
    await runTest(
      [
        { name: 'John _ Sally_s Wedding-001.JPG' },
        {
          name: 'John _ Sally_s Wedding-001.JPG.json',
          content: {
            title: 'John \u0026 Sally\u0027s Wedding-001.JPG',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
      ],
      [
        {
          name: "John & Sally's Wedding-001.JPG",
          timestamp: 86400,
        },
      ],
    )
  })

  it('handles mismatched extensions', async () => {
    await runTest(
      [
        { name: 'IMG_0001.JPEG' },
        {
          name: 'IMG_0001.PNG.json',
          content: {
            title: 'IMG_0001.PNG',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
      ],
      [
        {
          name: 'IMG_0001.PNG',
          timestamp: 86400,
        },
      ],
    )
  })

  it('handles poorly matching filenames', async () => {
    await runTest(
      [
        { name: 'A06B71E0-9D3A-2783-00000.mov' },
        {
          name: 'A06B71E0-9D3A-2783-0000.json',
          content: {
            title: 'A06B71E0-9D3A-2783-000001F73FAE3E03.mov',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
      ],
      [
        {
          name: 'A06B71E0-9D3A-2783-00000.mov',
          timestamp: 86400,
        },
      ],
    )
  })

  it('handles similar filenames with different extensions', async () => {
    await runTest(
      [
        {
          name: 'IMG_0001-edited.JPG',
          filesize: 10,
        },
        {
          name: 'IMG_0001.JPG.jpeg',
          filesize: 20,
        },
        {
          name: 'IMG_0001.JPG.json',
          content: {
            title: 'IMG_0001.JPG',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
        {
          name: 'IMG_0001.MOV.mp4',
          filesize: 30,
        },
        {
          name: 'IMG_0001.MOV.json',
          content: {
            title: 'IMG_0001.MOV',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
      ],
      [
        {
          name: 'IMG_0001.JPG',
          filesize: 10,
          timestamp: 86400,
        },
        {
          name: 'IMG_0001.MOV.mp4',
          filesize: 30,
          timestamp: 86400,
        },
      ],
    )
  })

  it('handles similar filenames with periods', async () => {
    await runTest(
      [
        {
          name: 'Road Trip-0001-edited.JPG',
          filesize: 10,
        },
        {
          name: 'Road Trip-0001.JPG',
          filesize: 20,
        },
        {
          name: 'Road Trip-0001.JPG.json',
          content: {
            title: 'Road Trip-0001.JPG',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
        {
          name: 'Road Trip.00-001-edited.jpg',
          filesize: 30,
        },
        {
          name: 'Road Trip.00-001.jpg',
          filesize: 40,
        },
        {
          name: 'Road Trip.00-001.jpg.json',
          content: {
            title: 'Road Trip.00-001.jpg',
            photoTakenTime: {
              timestamp: '86400',
            },
          },
        },
      ],
      [
        {
          name: 'Road Trip-0001.JPG',
          filesize: 10,
          timestamp: 86400,
        },
        {
          name: 'Road Trip.00-001.jpg',
          filesize: 30,
          timestamp: 86400,
        },
      ],
    )
  })
})

const runTest = async (inputFiles, outputFiles) => {
  const tempDir = await mkdtemp(
    path.join(os.tmpdir(), 'gphotos-takeout-repair-'),
  )
  const src = path.join(tempDir, 'src')
  const dest = path.join(tempDir, 'dest')
  try {
    await mkdir(src)
    for (const file of inputFiles) {
      await writeFile(
        path.join(src, file.name),
        file.content
          ? JSON.stringify(file.content)
          : Buffer.alloc(file.filesize ?? 0),
      )
    }

    await run({ src, dest })

    expect((await readdir(dest)).sort()).toStrictEqual(
      outputFiles.map((file) => file.name).sort(),
    )
    for (const { name, timestamp, filesize = 0 } of outputFiles) {
      const stats = await stat(path.join(dest, name))
      expect(Math.floor(stats.mtimeMs / 1000)).toBe(timestamp)
      expect(stats.size).toBe(filesize)
    }
  } finally {
    await rm(tempDir, { recursive: true, force: true })
  }
}
