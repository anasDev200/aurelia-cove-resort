---
name: booking-integrity-check
description: Use when writing or reviewing availability, booking, pricing, cancellation or admin-inventory code in Aurelia Cove Resort. Checklist for double-booking, price and date correctness.
---

# Booking integrity checklist

- Dates: `[checkIn, checkOut)`; checkout required and strictly after check-in; "past" judged in the resort timezone.
- Overlap: `existing.checkIn < req.checkOut && existing.checkOut > req.checkIn`; adjacent stays allowed.
- Only `active` units count; maintenance/inactive excluded; cancelled/expired/no_show bookings do not block.
- Room type is unavailable only if NO unit is free for the whole range.
- Allocation runs inside a Mongo transaction and re-checks overlap before insert. A race test exists.
- Price computed on the server from stored data; snapshot saved on the booking; client price ignored.
- Capacity (adults/children/maxGuests) validated server-side.
- Booking reference is non-guessable; `adminNote`/unit internals never returned to guests or public APIs.
- Cancellation never deletes; writes status history + audit log.
- Payment status stays separate from booking status; never claim payment succeeded without a gateway.
