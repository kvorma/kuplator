import { defineRelations } from "drizzle-orm";
import * as schema from "./schema";

export const relations = defineRelations(schema, (r) => ({
	fills: {
		compressor: r.one.compressors({
			from: r.fills.compressorId,
			to: r.compressors.id
		}),
		kuplero: r.one.kupleros({
			from: r.fills.userId,
			to: r.kupleros.id
		}),
		registry: r.one.registry({
			from: r.fills.tankId,
			to: r.registry.id
		}),
	},
	compressors: {
		fills: r.many.fills(),
		kupleros: r.many.kupleros({
			from: r.compressors.id.through(r.maintenance.compressorId),
			to: r.kupleros.id.through(r.maintenance.kupleroId)
		}),
	},
	kupleros: {
		fills: r.many.fills(),
		logbooksFixedBy: r.many.logbook({
			alias: "logbook_fixedBy_kupleros_id"
		}),
		logbooksSkipperId: r.many.logbook({
			alias: "logbook_skipperId_kupleros_id"
		}),
		compressors: r.many.compressors(),
		registries: r.many.registry(),
		userprefs: r.many.userprefs(),
		validations: r.many.validations(),
	},
	registry: {
		fills: r.many.fills(),
		kuplero: r.one.kupleros({
			from: r.registry.ownerId,
			to: r.kupleros.id
		}),
	},
	logbook: {
		kupleroFixedBy: r.one.kupleros({
			from: r.logbook.fixedBy,
			to: r.kupleros.id,
			alias: "logbook_fixedBy_kupleros_id"
		}),
		fleet: r.one.fleet({
			from: r.logbook.shipId,
			to: r.fleet.id
		}),
		kupleroSkipperId: r.one.kupleros({
			from: r.logbook.skipperId,
			to: r.kupleros.id,
			alias: "logbook_skipperId_kupleros_id"
		}),
		photos: r.many.photos(),
	},
	fleet: {
		logbooks: r.many.logbook(),
	},
	photos: {
		logbook: r.one.logbook({
			from: r.photos.logId,
			to: r.logbook.id
		}),
	},
	userprefs: {
		kuplero: r.one.kupleros({
			from: r.userprefs.userId,
			to: r.kupleros.id
		}),
	},
	validations: {
		kuplero: r.one.kupleros({
			from: r.validations.userId,
			to: r.kupleros.id
		}),
	},
}))