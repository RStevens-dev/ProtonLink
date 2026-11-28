#pragma once

#include <stdbool.h>

typedef struct {
    char ssid[33];
    char password[64];
    char status_url[256];
} pl_connection_t;

void pl_connection_load(pl_connection_t *config);
bool pl_connection_valid(const pl_connection_t *config);
bool pl_connection_save(const pl_connection_t *config);
void pl_connection_restart(void);
