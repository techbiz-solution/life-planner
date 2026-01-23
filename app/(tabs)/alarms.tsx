import { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    Switch,
    Modal,
    Platform,
    Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import DateTimePicker from '@react-native-community/datetimepicker';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth-context';

// Configure Notifications Handler
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

type Alarm = {
    id: string;
    time: string; // HH:MM:SS
    label: string | null;
    is_active: boolean;
    days_of_week: number[] | null;
    type: 'standard' | 'math_challenge' | 'shake_challenge';
};

export default function AlarmsScreen() {
    const { user } = useAuth();
    const [alarms, setAlarms] = useState<Alarm[]>([]);
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedTime, setSelectedTime] = useState(new Date());
    const [alarmLabel, setAlarmLabel] = useState('Alarm');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (user) {
            loadAlarms();
            registerForPushNotificationsAsync();
        }
    }, [user]);

    const registerForPushNotificationsAsync = async () => {
        if (Platform.OS === 'android') {
            await Notifications.setNotificationChannelAsync('default', {
                name: 'default',
                importance: Notifications.AndroidImportance.MAX,
                vibrationPattern: [0, 250, 250, 250],
                lightColor: '#FF231F7C',
            });
        }

        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;
        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }
        if (finalStatus !== 'granted') {
            Alert.alert('Permission needed', 'Failed to get push token for push notification!');
            return;
        }
    };

    const loadAlarms = async () => {
        setLoading(true);
        const { data, error } = await supabase
            .from('alarms')
            .select('*')
            .eq('user_id', user?.id)
            .is('deleted_at', null)
            .order('time', { ascending: true });

        if (error) {
            console.log('Error loading alarms:', error.message);
        } else {
            setAlarms(data || []);
            // Sync local notifications with DB state (simplified for demo)
        }
        setLoading(false);
    };

    const scheduleAlarmNotification = async (time: Date, id: string) => {
        // Native notifications not available on web
        if (Platform.OS === 'web') {
            console.log('Notifications not available on web');
            return;
        }

        // Schedule a notification
        // Note: This is a basic implementation. For recurring alarms, 
        // we would need more complex trigger logic found in expo-notifications.
        const trigger = new Date(time);
        if (trigger <= new Date()) {
            trigger.setDate(trigger.getDate() + 1);
        }

        const triggerInput: Notifications.CalendarTriggerInput = {
            type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
            hour: trigger.getHours(),
            minute: trigger.getMinutes(),
            repeats: true, // simplified daily repeat
        };

        await Notifications.scheduleNotificationAsync({
            identifier: id,
            content: {
                title: "Wake Up! ⏰",
                body: "It's time to get up!",
                data: { alarmId: id },
            },
            trigger: triggerInput,
        });
    };

    const addAlarm = async () => {
        if (!user) {
            Alert.alert('Auth', 'No user logged in');
            return;
        }

        console.log('Adding alarm for:', user.id);

        // Format time for DB (HH:MM:SS)
        const hours = selectedTime.getHours().toString().padStart(2, '0');
        const minutes = selectedTime.getMinutes().toString().padStart(2, '0');
        const dbTime = `${hours}:${minutes}:00`;

        const { data, error } = await supabase
            .from('alarms')
            .insert({
                time: dbTime, // sending as string for timetz/time
                label: alarmLabel,
                is_active: true,
                user_id: user.id,
                type: 'standard', // Default for now
            })
            .select()
            .single();

        if (error) {
            console.error('Alarm Error:', error);
            Alert.alert('Error creating alarm', error.message);
        } else {
            console.log('Alarm created:', data);
            await scheduleAlarmNotification(selectedTime, data.id);
            loadAlarms();
            setModalVisible(false);
        }
    };

    const toggleAlarm = async (alarm: Alarm) => {
        const newValue = !alarm.is_active;

        // Optimistic Update
        setAlarms(alarms.map(a => a.id === alarm.id ? { ...a, is_active: newValue } : a));

        const { error } = await supabase
            .from('alarms')
            .update({ is_active: newValue })
            .eq('id', alarm.id);

        if (error) {
            Alert.alert('Error', error.message);
            loadAlarms(); // Revert
        } else {
            if (newValue) {
                // Re-schedule
                const [h, m] = alarm.time.split(':');
                const date = new Date();
                date.setHours(parseInt(h), parseInt(m), 0);
                scheduleAlarmNotification(date, alarm.id);
            } else {
                // Cancel notification (only on native)
                if (Platform.OS !== 'web') {
                    await Notifications.cancelScheduledNotificationAsync(alarm.id);
                }
            }
        }
    };

    const deleteAlarm = async (id: string) => {
        Alert.alert('Delete Alarm', 'Are you sure?', [
            { text: 'Cancel' },
            {
                text: 'Delete', style: 'destructive', onPress: async () => {
                    if (Platform.OS !== 'web') {
                        await Notifications.cancelScheduledNotificationAsync(id);
                    }
                    const { error } = await supabase.from('alarms').update({ deleted_at: new Date().toISOString() }).eq('id', id);
                    if (!error) loadAlarms();
                }
            }
        ]);
    };

    const renderAlarm = ({ item }: { item: Alarm }) => {
        // Parse time string 'HH:MM:SS' or 'HH:MM:SS+ZZ'
        const timeParts = item.time.split(':');
        const date = new Date();
        date.setHours(parseInt(timeParts[0]), parseInt(timeParts[1]));

        return (
            <View style={styles.card}>
                <View style={styles.timeContainer}>
                    <Text style={styles.timeText}>
                        {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                    <Text style={styles.label}>{item.label || 'Alarm'}</Text>
                </View>
                <View style={styles.controls}>
                    <Switch
                        trackColor={{ false: '#767577', true: '#81b0ff' }}
                        thumbColor={item.is_active ? '#007AFF' : '#f4f3f4'}
                        onValueChange={() => toggleAlarm(item)}
                        value={item.is_active}
                    />
                    <TouchableOpacity onPress={() => deleteAlarm(item.id)} style={{ marginLeft: 15 }}>
                        <Ionicons name="trash-outline" size={24} color="#FF3B30" />
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Alarms</Text>
                <TouchableOpacity onPress={() => setModalVisible(true)}>
                    <Ionicons name="add" size={30} color="#007AFF" />
                </TouchableOpacity>
            </View>

            <FlatList
                data={alarms}
                renderItem={renderAlarm}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.list}
            />

            <Modal
                animationType="slide"
                transparent={true}
                visible={modalVisible}
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.centeredView}>
                    <View style={styles.modalView}>
                        <Text style={styles.modalTitle}>Set Alarm</Text>

                        {Platform.OS === 'web' ? (
                            <input
                                type="time"
                                value={`${selectedTime.getHours().toString().padStart(2, '0')}:${selectedTime.getMinutes().toString().padStart(2, '0')}`}
                                onChange={(e) => {
                                    const [hours, minutes] = e.target.value.split(':');
                                    const newTime = new Date();
                                    newTime.setHours(parseInt(hours), parseInt(minutes), 0);
                                    setSelectedTime(newTime);
                                }}
                                style={{ fontSize: 32, padding: 16, textAlign: 'center', border: '1px solid #ddd', borderRadius: 8, width: '100%' }}
                            />
                        ) : (
                            <DateTimePicker
                                value={selectedTime}
                                mode="time"
                                display="spinner"
                                onChange={(event, date) => date && setSelectedTime(date)}
                                style={{ height: 120, width: '100%' }}
                            />
                        )}

                        <View style={styles.modalButtons}>
                            <TouchableOpacity
                                style={[styles.button, styles.buttonClose]}
                                onPress={() => setModalVisible(false)}>
                                <Text style={styles.textStyle}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.button, styles.buttonSave]}
                                onPress={addAlarm}>
                                <Text style={[styles.textStyle, { color: '#fff' }]}>Save</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f2f2f7' },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 20,
        paddingTop: 60,
        backgroundColor: '#fff',
    },
    headerTitle: { fontSize: 32, fontWeight: 'bold' },
    list: { padding: 16 },
    card: {
        backgroundColor: '#fff',
        padding: 20,
        borderRadius: 15,
        marginBottom: 15,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    timeContainer: { flexDirection: 'column' },
    timeText: { fontSize: 32, fontWeight: '300' },
    label: { fontSize: 14, color: '#8e8e93', marginTop: 4 },
    controls: { flexDirection: 'row', alignItems: 'center' },

    // Modal
    centeredView: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    modalView: {
        margin: 20,
        backgroundColor: 'white',
        borderRadius: 20,
        padding: 35,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 5,
        width: '80%',
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 15,
    },
    modalButtons: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%',
        marginTop: 20,
    },
    button: {
        borderRadius: 10,
        padding: 15,
        elevation: 2,
        minWidth: 100,
        alignItems: 'center',
    },
    buttonClose: {
        backgroundColor: '#f2f2f7',
    },
    buttonSave: {
        backgroundColor: '#007AFF',
    },
    textStyle: {
        fontWeight: 'bold',
        textAlign: 'center',
    },
});
