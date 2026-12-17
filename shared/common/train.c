#include "../../engine/code/qcommon/q_shared.h"
#include "train.h"

#define MAX_POINTS	320
#define PHASES		7

typedef struct {
	vec3_t	p[MAX_POINTS];
	float	at[MAX_POINTS];			/* distance along the route */
	int		n;
} route_t;

static route_t	routes[2];
static float	stopAt[4], startAt[2];	/* stops: first platform and far end on route 0, then the same on route 1 */
static float	dwell[TRAIN_STOPS], cruise, accel, length[PHASES], cycle;
int				trainCount;
vec3_t			trainYard;
float			trainPitch;

void Train_Init( void ) {
	trainCount = 0;
	routes[0].n = routes[1].n = 0;
	cycle = 0;
}

/* Time to cover d with a smooth start and stop, or only one of the two. */
static float RunTime( float d, qboolean start, qboolean stop ) {
	float t = d/cruise;
	if ( start ) t += 0.5f*cruise/accel;
	if ( stop ) t += 0.5f*cruise/accel;
	return t;
}

/* How far along after t of those seconds, out of d; *speed is how fast. */
static float RunDistance( float d, float t, float total, qboolean start, qboolean stop, float *speed ) {
	float ramp = cruise/accel, left = total-t;
	if ( start && t < ramp ) {
		*speed = accel*t;
		return 0.5f*accel*t*t;
	}
	if ( stop && left < ramp ) {
		*speed = accel*left;
		return d-0.5f*accel*left*left;
	}
	*speed = cruise;
	return start ? 0.5f*cruise*ramp + cruise*( t-ramp ) : cruise*t;
}

void Train_Entity( const spawn_t *e ) {
	route_t *r;
	vec3_t d;
	float v[4];

	if ( Spawn_Is( e, "train_point" ) ) {
		r = &routes[Spawn_Float( e, "route", 0 ) != 0];
		if ( r->n == MAX_POINTS ) Com_Error( ERR_DROP, "too many train points" );
		Spawn_Vec( e, "origin", r->p[r->n] );
		r->at[r->n] = 0;
		if ( r->n ) {
			VectorSubtract( r->p[r->n], r->p[r->n-1], d );
			r->at[r->n] = r->at[r->n-1]+VectorLength( d );
		}
		r->n++;
	} else if ( Spawn_Is( e, "train_line" ) ) {
		Spawn_Floats( Spawn_String( e, "stops", "" ), stopAt, 4 );
		Spawn_Floats( Spawn_String( e, "starts", "" ), startAt, 2 );
		Spawn_Floats( Spawn_String( e, "dwell", "" ), dwell, 3 );
		Spawn_Floats( Spawn_String( e, "speed", "" ), v, 2 );
		cruise = v[0];
		accel = v[1];
		Spawn_Vec( e, "origin", trainYard );
		trainPitch = Spawn_Float( e, "pitch", 288 );
		trainCount = Spawn_Float( e, "count", 1 );
		if ( trainCount > TRAIN_MAX ) trainCount = TRAIN_MAX;
		length[0] = dwell[0];
		length[1] = RunTime( stopAt[1]-stopAt[0], qtrue, qtrue );
		length[2] = dwell[1];
		length[3] = RunTime( stopAt[3]-stopAt[2], qtrue, qtrue );
		length[4] = dwell[2];
		length[5] = RunTime( stopAt[2]-startAt[1], qtrue, qfalse );
		length[6] = RunTime( stopAt[0]-startAt[0], qfalse, qtrue );
		cycle = length[0]+length[1]+length[2]+length[3]+length[4]+length[5]+length[6];
	}
}

void Train_State( int num, int time, trainState_t *t ) {
	static const int routeOf[PHASES] = { 0, 0, 0, 1, 1, 1, 0 };
	static const int nextOf[PHASES] = { 0, 1, 1, 2, 2, -1, 0 };
	int ms = cycle*1000, phase;
	float now, d, o;

	memset( t, 0, sizeof( *t ) );
	now = ( ( time + num*( ms/trainCount ) ) % ms )*0.001f;
	for ( phase = 0 ; phase < PHASES-1 && now >= length[phase] ; phase++ ) now -= length[phase];
	t->route = routeOf[phase];
	t->next = nextOf[phase];
	t->since = now;
	t->left = length[phase]-now;
	t->stop = -1;
	switch ( phase ) {
	case 0:	t->stop = 0; t->s = stopAt[0]; break;
	case 2:	t->stop = 1; t->s = stopAt[1]; break;
	case 4:	t->stop = 2; t->s = stopAt[2]; break;
	case 1:	t->s = stopAt[0]+RunDistance( stopAt[1]-stopAt[0], now, length[1], qtrue, qtrue, &t->speed ); break;
	case 3:	t->s = stopAt[3]-RunDistance( stopAt[3]-stopAt[2], now, length[3], qtrue, qtrue, &t->speed ); break;
	case 5:	d = stopAt[2]-startAt[1]; t->s = stopAt[2]-RunDistance( d, now, length[5], qtrue, qfalse, &t->speed ); t->hidden = t->left < 0.5f; break;
	case 6:	t->s = startAt[0]+RunDistance( stopAt[0]-startAt[0], now, length[6], qfalse, qtrue, &t->speed ); t->hidden = now < 0.5f; break;
	}
	if ( t->stop >= 0 ) {
		o = ( now-1.0f )/2.0f;
		d = ( t->left-1.2f )/2.0f;
		if ( d < o ) o = d;
		o = o < 0 ? 0 : o > 1 ? 1 : o;
		t->open = o*o*( 3-2*o );
	}
}

static void Along( const route_t *r, float s, vec3_t out ) {
	int lo = 0, hi = r->n-1, mid;
	float f;
	while ( hi-lo > 1 ) {
		mid = ( lo+hi ) >> 1;
		if ( r->at[mid] <= s ) lo = mid; else hi = mid;
	}
	f = ( s-r->at[lo] )/( r->at[hi]-r->at[lo] );
	VectorSubtract( r->p[hi], r->p[lo], out );
	VectorMA( r->p[lo], f, out, out );
}

/* A car hangs between its two axles, so it turns the way a real one does. */
void Train_Car( const trainState_t *t, int car, vec3_t origin, vec3_t axis[3] ) {
	const route_t *r = &routes[t->route];
	float s = t->s+( car-( TRAIN_CARS-1 )*0.5f )*trainPitch, axle = trainPitch*0.32f;
	vec3_t a, b, up;

	Along( r, s-axle, a );
	Along( r, s+axle, b );
	VectorAdd( a, b, origin );
	VectorScale( origin, 0.5f, origin );
	VectorSubtract( b, a, axis[1] );
	VectorNormalize( axis[1] );
	VectorSet( up, 0, 0, 1 );
	CrossProduct( axis[1], up, axis[0] );
	VectorNormalize( axis[0] );
	CrossProduct( axis[0], axis[1], axis[2] );
}

static void InCar( const trainState_t *t, int car, const vec3_t local, vec3_t world, float *yaw ) {
	vec3_t origin, axis[3];
	float y = local[1]-( car-( TRAIN_CARS-1 )*0.5f )*trainPitch;
	Train_Car( t, car, origin, axis );
	VectorMA( origin, local[0], axis[0], world );
	VectorMA( world, y, axis[1], world );
	VectorMA( world, local[2], axis[2], world );
	*yaw = AngleNormalize180( atan2( axis[1][1], axis[1][0] )*180/M_PI-90 );
}

void Train_Place( const trainState_t *t, const vec3_t yardPoint, vec3_t world, float *yaw ) {
	vec3_t local, other;
	float u, f, yaw2;
	int car;

	VectorSubtract( yardPoint, trainYard, local );
	u = local[1]/trainPitch+TRAIN_CARS*0.5f;
	car = u < 0 ? 0 : u >= TRAIN_CARS ? TRAIN_CARS-1 : (int)u;
	InCar( t, car, local, world, yaw );
	/* in the passage between two cars, ease from one to the other */
	f = u-car;
	if ( f > 0.92f && car < TRAIN_CARS-1 ) {
		InCar( t, car+1, local, other, &yaw2 );
		f = ( f-0.92f )/0.16f;
	} else if ( f < 0.08f && car > 0 ) {
		InCar( t, car-1, local, other, &yaw2 );
		f = ( 0.08f-f )/0.16f;
	} else return;
	VectorSubtract( other, world, other );
	VectorMA( world, f, other, world );
	*yaw += f*AngleNormalize180( yaw2-*yaw );
}

void Train_StopAt( int stop, vec3_t middle ) {
	Along( &routes[stop == 2], stopAt[stop], middle );
}

int Train_Side( int stop ) {
	return stop == 2 ? -1 : 1;
}
