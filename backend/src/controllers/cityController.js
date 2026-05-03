/**
 * Города: список, по slug / id, создание (модератор+), CRUD (superadmin), смена города пользователем.
 */
import { prisma } from '../lib/prisma.js';
import { createAuditLog } from '../services/auditLogService.js';
import { getAuditMeta } from '../utils/auditMeta.js';

function parseId(param) {
  const id = Number(param);
  return Number.isInteger(id) ? id : null;
}

function slugify(name, explicitSlug) {
  const raw =
    explicitSlug != null && String(explicitSlug).trim()
      ? String(explicitSlug).trim()
      : String(name || '').trim();
  let s = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!s) {
    s = `city-${Date.now()}`;
  }
  return s.slice(0, 80);
}

export async function getAllCities(req, res) {
  try {
    const cities = await prisma.city.findMany({
      where: { isActive: true },
      include: {
        _count: {
          select: { residents: true, groups: true, events: true },
        },
      },
      orderBy: { name: 'asc' },
    });
    res.json(cities);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении городов' });
  }
}

export async function getCityBySlug(req, res) {
  try {
    const { slug } = req.params;
    const city = await prisma.city.findFirst({
      where: { slug, isActive: true },
    });
    if (!city) {
      return res.status(404).json({ message: 'Город не найден' });
    }
    res.json(city);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении города' });
  }
}

export async function getCityByNumericId(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const city = await prisma.city.findFirst({
      where: { id, isActive: true },
    });
    if (!city) {
      return res.status(404).json({ message: 'Город не найден' });
    }
    res.json(city);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при получении города' });
  }
}

export async function createCity(req, res) {
  try {
    const { name, slug: slugBody, region, timezone } = req.body || {};
    const userId = req.user.id;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Укажите название города' });
    }

    const slug = slugify(name, slugBody);
    const meta = getAuditMeta(req);

    const city = await prisma.$transaction(async (tx) => {
      const c = await tx.city.create({
        data: {
          name: String(name).trim(),
          slug,
          region: region != null ? String(region).trim() || null : null,
          timezone: timezone != null && String(timezone).trim() ? String(timezone).trim() : 'Europe/Moscow',
          createdBy: userId,
        },
      });

      const templates = ['Общий чат', 'Новости города', 'Мероприятия'];
      for (const roomName of templates) {
        await tx.chatRoom.create({
          data: {
            name: roomName,
            type: 'PUBLIC',
            cityId: c.id,
            createdBy: userId,
            members: {
              create: { userId, role: 'OWNER' },
            },
          },
        });
      }

      return c;
    });

    await createAuditLog({
      userId,
      action: 'CREATE',
      entity: 'CITY',
      entityId: city.id,
      newValue: { name: city.name, slug: city.slug },
      ...meta,
    });

    res.status(201).json(city);
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ message: 'Город с таким именем или slug уже существует' });
    }
    console.error(error);
    res.status(500).json({ message: 'Ошибка при создании города' });
  }
}

export async function updateCity(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const userId = req.user.id;
    const { name, slug, region, timezone, isActive } = req.body || {};

    const oldCity = await prisma.city.findUnique({ where: { id } });
    if (!oldCity) {
      return res.status(404).json({ message: 'Город не найден' });
    }

    const data = {};
    if (name !== undefined) data.name = String(name).trim();
    if (slug !== undefined) {
      data.slug = slugify(slug, slug);
    }
    if (region !== undefined) data.region = region == null ? null : String(region).trim() || null;
    if (timezone !== undefined) data.timezone = String(timezone).trim() || 'Europe/Moscow';
    if (isActive !== undefined) data.isActive = Boolean(isActive);

    const city = await prisma.city.update({
      where: { id },
      data,
    });

    const meta = getAuditMeta(req);
    await createAuditLog({
      userId,
      action: 'UPDATE',
      entity: 'CITY',
      entityId: city.id,
      oldValue: { name: oldCity.name, isActive: oldCity.isActive, slug: oldCity.slug },
      newValue: { name: city.name, isActive: city.isActive, slug: city.slug },
      ...meta,
    });

    res.json(city);
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ message: 'Конфликт имени или slug' });
    }
    console.error(error);
    res.status(500).json({ message: 'Ошибка при обновлении города' });
  }
}

export async function deleteCity(req, res) {
  try {
    const id = parseId(req.params.id);
    if (id == null) {
      return res.status(400).json({ message: 'Некорректный id' });
    }
    const userId = req.user.id;

    const city = await prisma.city.findUnique({ where: { id } });
    if (!city) {
      return res.status(404).json({ message: 'Город не найден' });
    }

    await prisma.city.update({
      where: { id },
      data: { isActive: false },
    });

    const meta = getAuditMeta(req);
    await createAuditLog({
      userId,
      action: 'DELETE',
      entity: 'CITY',
      entityId: id,
      oldValue: { name: city.name },
      ...meta,
    });

    res.json({ message: 'Город деактивирован' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при удалении города' });
  }
}

export async function switchCity(req, res) {
  try {
    const cityId = parseId(req.body?.cityId);
    const userId = req.user.id;

    if (cityId == null) {
      return res.status(400).json({ message: 'Укажите cityId' });
    }

    const city = await prisma.city.findFirst({
      where: { id: cityId, isActive: true },
    });
    if (!city) {
      return res.status(404).json({ message: 'Город не найден' });
    }

    const oldPref = await prisma.user.findUnique({
      where: { id: userId },
      select: { preferredCityId: true },
    });

    await prisma.user.update({
      where: { id: userId },
      data: { preferredCityId: cityId },
    });

    const meta = getAuditMeta(req);
    await createAuditLog({
      userId,
      action: 'SWITCH_CITY',
      entity: 'USER',
      entityId: userId,
      oldValue: { preferredCityId: oldPref?.preferredCityId ?? null },
      newValue: { preferredCityId: cityId, cityName: city.name },
      ...meta,
    });

    res.json({ message: `Город переключён на ${city.name}`, city });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка при переключении города' });
  }
}
