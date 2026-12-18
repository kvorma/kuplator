#!/bin/bash

# gets icons from google. beer is what library needs, app has the rest

app="add_circle,add_photo_alternate,arrow_drop_down,background_dot_small,background_dot_large,blur_off,build,cards_stack,close,dangerous,dark_mode,edit,key,landscape_2,landscape_2_off,light_mode,light_mode_auto,lock_reset,login,logout,notifications,notifications_off,opacity,person_add,person_edit,palette,photo_camera,search,support,table,visibility" 
beer="check,check_box,check_box_outline_blank,indeterminate_check_box,radio_button_checked,radio_button_unchecked"
ggle="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@300,0..1&icon_names="
fonts="${ggle}${beer},${app}&display=swap"

ua='user-agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36'

#echo $fonts

url=`curl -sH "$ua" "$fonts" | awk -F'(' '/src:/ {print $2}' | awk -F')' '{print $1}' `

echo $url
set -x
curl -sH "$ua" -o fonts.woff2 "$url"
