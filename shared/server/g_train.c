#include "../../engine/code/qcommon/q_shared.h"
#include "../../engine/code/game/bg_public.h"
#include "g_train.h"

/* Across the train, from its middle line, in game units (32 a metre): the doors are at 39, the platform begins at 42. */
#define INSIDE		37			/* closer than this is aboard */
#define OFF			45			/* further than this is on the platform */
#define SAFE_IN		28			/* clear of the doors, either side of them */
#define SAFE_OUT	58
#define LAST_CALL	4.2f		/* seconds before it leaves the map that anyone still aboard is put off */

static qboolean	shutBefore[TRAIN_MAX];
static int		rideFade, leaving;

void Ride_Init( void ) {
	memset( shutBefore, 0, sizeof( shutBefore ) );
	rideFade = leaving = 0;
}

static void Turn( playerState_t *ps, float yaw ) {
	float a = yaw*M_PI/180, x = ps->velocity[0], y = ps->velocity[1];
	ps->delta_angles[YAW] += ANGLE2SHORT( yaw );
	ps->viewangles[YAW] = AngleNormalize180( ps->viewangles[YAW]+yaw );
	ps->velocity[0] = x*cos( a )-y*sin( a );
	ps->velocity[1] = x*sin( a )+y*cos( a );
	ps->eFlags ^= EF_TELEPORT_BIT;
}

/* A standing train is straight, so its middle gives the whole thing. */
static void ToTrain( const trainState_t *t, const vec3_t world, vec3_t local, float *yaw ) {
	vec3_t origin, d, axis[3], first;
	Train_Car( t, 0, first, axis );
	Train_Car( t, TRAIN_CARS-1, origin, axis );
	VectorAdd( origin, first, origin );
	VectorScale( origin, 0.5f, origin );
	VectorSubtract( world, origin, d );
	local[0] = DotProduct( d, axis[0] );
	local[1] = DotProduct( d, axis[1] );
	local[2] = DotProduct( d, axis[2] );
	*yaw = atan2( axis[1][1], axis[1][0] )*180/M_PI-90;
}

static void GetOff( playerState_t *ps, const trainState_t *t ) {
	vec3_t world;
	float yaw;
	Train_Place( t, ps->origin, world, &yaw );
	VectorCopy( world, ps->origin );
	ps->stats[STAT_TRAIN] = 0;
	Turn( ps, yaw );
}

int Ride_Think( playerState_t *ps, int time ) {
	trainState_t t;
	vec3_t local;
	float yaw, side;
	int i, fade = 0;

	if ( !trainCount ) return 0;
	if ( ps->stats[STAT_TRAIN] ) {
		Train_State( ps->stats[STAT_TRAIN]-1, time, &t );
		if ( t.stop < 0 ) return 0;
		side = Train_Side( t.stop );
		if ( ( ps->origin[0]-trainYard[0] )*side > OFF ) GetOff( ps, &t );
		else if ( t.stop == 2 && t.left < LAST_CALL ) {
			if ( !leaving ) leaving = time;
			fade = ( time-leaving )/6;
			if ( fade >= 100 ) {
				/* out of the nearest door; each car has two, a quarter of the way in from either end */
				i = floor( ( ps->origin[1]-trainYard[1] )/( trainPitch*0.5f ) );
				if ( i < -TRAIN_CARS ) i = -TRAIN_CARS;
				if ( i > TRAIN_CARS-1 ) i = TRAIN_CARS-1;
				ps->origin[1] = trainYard[1]+( i+0.5f )*trainPitch*0.5f;
				ps->origin[0] = trainYard[0]+side*( SAFE_OUT+8 );
				VectorClear( ps->velocity );
				GetOff( ps, &t );
				leaving = 0;
				rideFade = time;
			}
		}
	} else {
		leaving = 0;
		for ( i = 0 ; i < trainCount ; i++ ) {
			Train_State( i, time, &t );
			if ( t.stop < 0 || t.open < 0.5f ) continue;
			ToTrain( &t, ps->origin, local, &yaw );
			if ( fabs( local[0] ) > INSIDE || fabs( local[1] ) > TRAIN_CARS*trainPitch*0.5f || local[2] < 0 || local[2] > 80 ) continue;
			VectorAdd( trainYard, local, ps->origin );
			ps->stats[STAT_TRAIN] = i+1;
			Turn( ps, -yaw );
			break;
		}
	}
	if ( rideFade && time-rideFade < 900 ) fade = 100-( time-rideFade )/9;
	return fade > 100 ? 100 : fade;
}

qboolean Ride_GateOpen( const char *name, const playerState_t *ps, int time ) {
	trainState_t t;
	int i;

	if ( !Q_strncmp( name, "stop", 4 ) ) {
		for ( i = 0 ; i < trainCount ; i++ ) {
			Train_State( i, time, &t );
			if ( t.stop == atoi( name+4 ) && t.open >= 0.5f ) return qtrue;
		}
		return qfalse;
	}
	if ( !trainCount || !ps->stats[STAT_TRAIN] ) return qfalse;
	Train_State( ps->stats[STAT_TRAIN]-1, time, &t );
	return t.stop >= 0 && t.open >= 0.5f && ( Train_Side( t.stop ) > 0 ) == !strcmp( name, "right" );
}

void Ride_ClearGates( playerState_t *ps, int time ) {
	trainState_t t;
	vec3_t local, origin, axis[3];
	float x, yaw;
	int i, side;
	qboolean shut;

	for ( i = 0 ; i < trainCount ; i++ ) {
		Train_State( i, time, &t );
		shut = t.stop < 0 || t.open < 0.5f;
		if ( shut && !shutBefore[i] && t.stop >= 0 ) {
			side = Train_Side( t.stop );
			if ( ps->stats[STAT_TRAIN] == i+1 ) {
				x = ( ps->origin[0]-trainYard[0] )*side;
				if ( x > SAFE_IN && x < SAFE_OUT ) ps->origin[0] = trainYard[0]+side*SAFE_IN;
			} else if ( !ps->stats[STAT_TRAIN] ) {
				ToTrain( &t, ps->origin, local, &yaw );
				x = local[0]*side;
				if ( x > SAFE_IN && x < SAFE_OUT && fabs( local[1] ) < TRAIN_CARS*trainPitch*0.5f && local[2] > 0 && local[2] < 80 ) {
					Train_Car( &t, 0, origin, axis );
					VectorMA( ps->origin, side*( SAFE_OUT-x ), axis[0], ps->origin );
				}
			}
		}
		shutBefore[i] = shut;
	}
}
