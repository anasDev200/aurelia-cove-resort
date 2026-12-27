import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { AccommodationUnit, Faq, Facility, Page, RoomType, SiteSettings } from '../models/index.js';
import { facilities, faqs, pages, roomTypes, settings } from './data.js';

async function run() {
  await connectDb();

  await SiteSettings.updateOne({ key: 'main' }, { $set: settings }, { upsert: true });

  let unitCount = 0;
  for (const { floors, prefix, ...rt } of roomTypes) {
    const doc = await RoomType.findOneAndUpdate({ slug: rt.slug }, { $set: rt }, { upsert: true, returnDocument: 'after', runValidators: true });
    for (const [i, floor] of floors.entries()) {
      const unitCode = `${prefix}-${floor}${String(i + 1).padStart(2, '0')}`;
      await AccommodationUnit.updateOne(
        { unitCode },
        { $setOnInsert: { roomType: doc._id, unitCode, floor, status: 'active' } },
        { upsert: true },
      );
      unitCount++;
    }
  }

  for (const f of facilities) await Facility.updateOne({ slug: f.slug }, { $set: f }, { upsert: true });
  for (const f of faqs) await Faq.updateOne({ question: f.question }, { $set: f }, { upsert: true });
  for (const p of pages) await Page.updateOne({ slug: p.slug }, { $set: p }, { upsert: true });

  console.log(
    `Seeded: ${roomTypes.length} room types, ${unitCount} units, ${facilities.length} facilities, ${faqs.length} FAQs, ${pages.length} pages, site settings.`,
  );
}

run()
  .catch((err) => {
    console.error('Seed failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
