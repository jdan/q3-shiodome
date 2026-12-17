/* Drawing and hearing trains, and looking out of one. See common/train.h for how they work.

   Map entities: "train_part" is a piece of a car, measured from the middle of its floor.
     cars    bits, 1 for the rearmost car          slide   how far it moves forward when doors open
     side    1 or -1: only opens on that side      route   only on trains going out (0) or back (1)
     next    only on the player's own train, when it is heading for that stop (-1: off the map)
   "platform_door" is a piece of the doors at a "stop", and slides by "move". */
#include "cg.h"

#define MAX_PARTS		32
#define MAX_COPIES		24
#define MAX_PLATFORM	16
#define TRAIN_ENTITY	940			/* sounds: after AMBIENCE_ENTITY's */
#define ANY				99
#define PLATFORM		1100		/* near enough to a stop to hear its announcements */
#define SILENT			1500		/* far enough away not to be heard */

static struct {
	qhandle_t	model[MAX_COPIES];
	int			n, used, cars, side, route, next;
	float		slide;
} parts[MAX_PARTS];
static struct { qhandle_t model; int stop; vec3_t move; } platform[MAX_PLATFORM];
static int			numParts, numPlatform;
static sfxHandle_t	sndRun, sndDoors, sndNext, sndArrive;
static trainState_t	before[TRAIN_MAX];
static qboolean		known;

void CG_InitTrains( void ) {
	numParts = numPlatform = 0;
	known = qfalse;
}

void CG_TrainEntity( const spawn_t *e ) {
	float v[MAX_COPIES];
	int i;

	if ( Spawn_Is( e, "train_line" ) ) {
		sndRun = trap_S_RegisterSound( "sound/train.wav", qfalse );
		sndDoors = trap_S_RegisterSound( "sound/doors.wav", qfalse );
		sndNext = trap_S_RegisterSound( "sound/next.wav", qfalse );
		sndArrive = trap_S_RegisterSound( "sound/arrive.wav", qfalse );
	} else if ( Spawn_Is( e, "train_part" ) && numParts < MAX_PARTS ) {
		parts[numParts].n = Spawn_Floats( Spawn_String( e, "models", "" ), v, MAX_COPIES );
		for ( i = 0 ; i < parts[numParts].n ; i++ ) parts[numParts].model[i] = trap_R_RegisterModel( va( "*%i", (int)v[i] ) );
		parts[numParts].cars = Spawn_Float( e, "cars", 63 );
		parts[numParts].side = Spawn_Float( e, "side", 0 );
		parts[numParts].slide = Spawn_Float( e, "slide", 0 );
		parts[numParts].route = Spawn_Float( e, "route", ANY );
		parts[numParts].next = Spawn_Float( e, "next", ANY );
		numParts++;
	} else if ( Spawn_Is( e, "platform_door" ) && numPlatform < MAX_PLATFORM ) {
		platform[numPlatform].model = trap_R_RegisterModel( Spawn_String( e, "model", "" ) );
		platform[numPlatform].stop = Spawn_Float( e, "stop", 0 );
		Spawn_Vec( e, "move", platform[numPlatform].move );
		numPlatform++;
	}
}

void CG_RideView( vec3_t eye, vec3_t angles ) {
	trainState_t t;
	vec3_t from;
	float yaw;

	if ( !trainCount || !cg.ps.stats[STAT_TRAIN] ) return;
	Train_State( cg.ps.stats[STAT_TRAIN]-1, cg.time, &t );
	VectorCopy( eye, from );
	Train_Place( &t, from, eye, &yaw );
	angles[YAW] += yaw;
}

static void AddModel( qhandle_t model, const vec3_t origin, vec3_t axis[3] ) {
	refEntity_t re;
	memset( &re, 0, sizeof( re ) );
	re.hModel = model;
	VectorCopy( origin, re.origin );
	VectorCopy( origin, re.oldorigin );
	AxisCopy( axis, re.axis );
	trap_R_AddRefEntityToScene( &re );
}

/* The stop after this one, whether standing or moving. */
static int Heading( const trainState_t *t ) {
	if ( t->stop < 0 ) return t->next;
	return t->stop == TRAIN_STOPS-1 ? -1 : t->stop+1;
}

static void AddTrain( int num, const trainState_t *t, const vec3_t ear, vec3_t nearest ) {
	qboolean mine = cg.ps.stats[STAT_TRAIN] == num+1;
	vec3_t origin, at, axis[3], d;
	float best = -1;
	int car, i;

	for ( car = 0 ; car < TRAIN_CARS ; car++ ) {
		Train_Car( t, car, origin, axis );
		VectorSubtract( origin, ear, d );
		if ( best < 0 || VectorLength( d ) < best ) {
			best = VectorLength( d );
			VectorCopy( origin, nearest );
		}
		for ( i = 0 ; i < numParts ; i++ ) {
			if ( !( parts[i].cars & ( 1 << car ) ) || parts[i].used == parts[i].n ) continue;
			if ( parts[i].route != ANY && parts[i].route != t->route ) continue;
			if ( parts[i].next != ANY && ( !mine || parts[i].next != Heading( t ) ) ) continue;
			VectorCopy( origin, at );
			if ( t->open > 0 && parts[i].side == Train_Side( t->stop ) ) VectorMA( at, parts[i].slide*t->open, axis[1], at );
			AddModel( parts[i].model[parts[i].used++], at, axis );
		}
	}
}

/* There's no volume control for a loop, only distance: so a slow train's sound comes from further away. */
static void Hear( int num, const trainState_t *t, const vec3_t ear, const vec3_t nearest, float top ) {
	vec3_t d, from;
	float away, far;

	if ( t->speed <= 1 ) return;
	VectorSubtract( nearest, ear, d );
	away = VectorNormalize( d );
	if ( away < 1 ) VectorSet( d, 0, 0, -1 );
	if ( cg.ps.stats[STAT_TRAIN] == num+1 ) away = 90;
	far = away+700*( 1-t->speed/top );
	if ( far > SILENT ) return;
	VectorMA( ear, far, d, from );
	trap_S_AddRealLoopingSound( TRAIN_ENTITY+num, from, vec3_origin, sndRun );
}

static qboolean Passed( float was, float now, float mark ) {
	return was < mark && now >= mark;
}

void CG_AddTrains( const vec3_t ear ) {
	static float top = 1;
	trainState_t t, *b;
	vec3_t nearest, at;
	float open[TRAIN_STOPS];
	int i;

	if ( !trainCount ) return;
	for ( i = 0 ; i < numParts ; i++ ) parts[i].used = 0;
	for ( i = 0 ; i < TRAIN_STOPS ; i++ ) open[i] = 0;
	for ( i = 0 ; i < trainCount ; i++ ) {
		Train_State( i, cg.time, &t );
		b = &before[i];
		if ( t.stop >= 0 ) open[t.stop] = t.open;
		if ( t.speed > top ) top = t.speed;
		if ( !t.hidden ) {
			AddTrain( i, &t, ear, nearest );
			Hear( i, &t, ear, nearest, top );
			if ( known ) {
				/* chimes: doors opening, doors about to shut, next stop (aboard), train coming in (platform) */
				if ( t.stop >= 0 && b->stop == t.stop && ( Passed( b->since, t.since, 0.6f ) || Passed( -b->left, -t.left, -4.6f ) ) )
					trap_S_StartSound( nearest, ENTITYNUM_WORLD, CHAN_AUTO, sndDoors );
				if ( cg.ps.stats[STAT_TRAIN] == i+1 && t.stop < 0 && b->stop < 0 && Passed( b->since, t.since, 4 ) )
					trap_S_StartLocalSound( sndNext, CHAN_LOCAL_SOUND );
				if ( !cg.ps.stats[STAT_TRAIN] && t.stop < 0 && t.next >= 0 && b->stop < 0 && Passed( -b->left, -t.left, -11 ) ) {
					Train_StopAt( t.next, at );
					if ( Distance( at, ear ) < PLATFORM ) trap_S_StartLocalSound( sndArrive, CHAN_LOCAL_SOUND );
				}
			}
		}
		*b = t;
	}
	known = qtrue;
	for ( i = 0 ; i < numPlatform ; i++ ) {
		VectorScale( platform[i].move, open[platform[i].stop], at );
		AddModel( platform[i].model, at, axisDefault );
	}
}
