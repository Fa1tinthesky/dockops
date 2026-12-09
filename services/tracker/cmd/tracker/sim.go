package main

// The routes a parcel can take, as carrier event codes. web (lib/tracking.ts) and the seed use the same codes.
var (
	routeDelivered = []string{"picked_up", "in_transit", "out_for_delivery", "delivered"}
	routeStuck     = []string{"picked_up", "in_transit"} // the carrier stops scanning it
	routeFailed    = []string{"picked_up", "in_transit", "address_unknown"}
)

// route picks a parcel's fate from the last digit of its tracking number: 0 stuck, 1 failed, 2-9 delivered.
// Tracking numbers are random, so that is about 10/10/80, and the same parcel always gets the same story,
// across restarts and with nothing stored. The seed relies on it to keep its stuck parcels stuck.
func route(trackingNo string) []string {
	for i := len(trackingNo) - 1; i >= 0; i-- {
		switch c := trackingNo[i]; {
		case c == '0':
			return routeStuck
		case c == '1':
			return routeFailed
		case c >= '2' && c <= '9':
			return routeDelivered
		}
	}
	return routeDelivered
}

// nextCode is the event that follows last on the parcel's route, or "" when there is none:
// the route has ended, or last is not on it (someone else's event), so the parcel is left alone.
func nextCode(trackingNo, last string) string {
	r := route(trackingNo)
	if last == "" || last == "label_created" {
		return r[0]
	}
	for i, code := range r {
		if code == last && i+1 < len(r) {
			return r[i+1]
		}
	}
	return ""
}
