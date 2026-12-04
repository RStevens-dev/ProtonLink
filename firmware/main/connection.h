#pragma once

#include <stdbool.h>
#include "link_display.h"

typedef struct {
    char ssid[33];
    char password[64];
    char status_url[256];
} pl_connection_t;

void pl_connection_load(pl_connection_t *config);
bool pl_connection_valid(const pl_connection_t *config);
bool pl_connection_save(const pl_connection_t *config);
void pl_connection_restart(void);

#include <stddef.h>
#define PL_WIFI_SCAN_MAX 8
typedef struct { char ssid[33]; int rssi; bool secured; } pl_wifi_entry_t;
typedef struct { unsigned generation,count; bool ok,running; pl_wifi_entry_t entries[PL_WIFI_SCAN_MAX]; } pl_wifi_scan_t;
bool pl_wifi_scan_request(void);
bool pl_wifi_scan_snapshot(pl_wifi_scan_t *out);
bool pl_discovery_request(void);
int pl_discovery_snapshot(char *out,size_t cap);

const char *pl_wifi_status_text(void);
pl_link_stage_t pl_link_stage(void);
bool pl_last_status_age(unsigned *seconds);

bool pl_reconnecting(void);

bool pl_wifi_signal(int *dbm);
