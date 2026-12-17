#include "../../engine/code/qcommon/q_shared.h"
#include "../../engine/code/game/bg_public.h"
#include "walk.h"

#define MAX_CONVEYORS 16

typedef struct { vec3_t mins, maxs, velocity; } conveyor_t;
static conveyor_t	conveyors[MAX_CONVEYORS];
static int			numConveyors;

/* Quake's player is a metre wide, too wide for a ticket gate. The worldspawn key "radius" makes them slimmer:
   Pmove always asks about its own box, so narrow the question on its way to the world. */
typedef void (*tracefn_t)( trace_t *, const vec3_t, const vec3_t, const vec3_t, const vec3_t, int, int );
static float		radius;
static tracefn_t	worldTrace;

static void NarrowTrace( trace_t *out, const vec3_t start, const vec3_t mins, const vec3_t maxs, const vec3_t end, int pass, int mask ) {
	vec3_t lo, hi;
	int i;
	VectorCopy( mins, lo );
	VectorCopy( maxs, hi );
	for ( i = 0 ; i < 2 ; i++ ) {
		if ( lo[i] < -radius ) lo[i] = -radius;
		if ( hi[i] > radius ) hi[i] = radius;
	}
	worldTrace( out, start, lo, hi, end, pass, mask );
}

void Walk_Init( void ) {
	numConveyors = 0;
	radius = 15;
}

void Walk_Entity( const spawn_t *e ) {
	conveyor_t *c;
	if ( Spawn_Is( e, "worldspawn" ) ) radius = Spawn_Float( e, "radius", 15 );
	if ( !Spawn_Is( e, "trigger_conveyor" ) || numConveyors == MAX_CONVEYORS ) return;
	c = &conveyors[numConveyors++];
	Spawn_Vec( e, "mins", c->mins );
	Spawn_Vec( e, "maxs", c->maxs );
	Spawn_Vec( e, "velocity", c->velocity );
}

/* Escalators carry whoever stands in their volume. */
static void Carry( pmove_t *pm, int msec ) {
	static const vec3_t mins = { -15, -15, -24 }, maxs = { 15, 15, 32 };
	playerState_t *ps = pm->ps;
	conveyor_t *c;
	trace_t tr;
	vec3_t from, end;
	int i;

	if ( msec > 200 ) msec = 200;
	for ( i = 0, c = conveyors ; i < numConveyors ; i++, c++ ) {
		if ( ps->origin[0] < c->mins[0] || ps->origin[0] > c->maxs[0]
			|| ps->origin[1] < c->mins[1] || ps->origin[1] > c->maxs[1]
			|| ps->origin[2] < c->mins[2] || ps->origin[2] > c->maxs[2] ) continue;
		/* up a little, along, and back down, to clear the lip at the top */
		VectorCopy( ps->origin, from );
		from[2] += 8;
		pm->trace( &tr, ps->origin, mins, maxs, from, ps->clientNum, pm->tracemask );
		VectorCopy( tr.endpos, from );
		VectorMA( from, msec*0.001f, c->velocity, end );
		pm->trace( &tr, from, mins, maxs, end, ps->clientNum, pm->tracemask );
		if ( tr.startsolid ) return;
		VectorCopy( tr.endpos, from );
		VectorCopy( from, end );
		end[2] -= 8;
		pm->trace( &tr, from, mins, maxs, end, ps->clientNum, pm->tracemask );
		VectorCopy( tr.endpos, ps->origin );
		return;
	}
}

void Walk_Move( pmove_t *pm ) {
	pm->cmd.upmove = 0;							/* no jumping or crouching */
	pm->cmd.weapon = WP_NONE;
	pm->cmd.buttons &= BUTTON_TALK | BUTTON_WALKING;
	pm->tracemask = MASK_PLAYERSOLID;
	worldTrace = pm->trace;
	pm->trace = NarrowTrace;
	Carry( pm, pm->cmd.serverTime - pm->ps->commandTime );
	Pmove( pm );
}
