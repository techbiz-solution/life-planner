import { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Modal,
    TextInput,
    FlatList,
    SafeAreaView,
} from 'react-native';
import { Calendar, DateData } from 'react-native-calendars';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth-context';

type Event = {
    id: string;
    title: string;
    start_at: string;
    end_at: string;
    is_all_day: boolean;
    description: string | null;
    location: string | null;
};

export default function PlannerScreen() {
    const { user } = useAuth();
    const [events, setEvents] = useState<Event[]>([]);
    const [selectedDate, setSelectedDate] = useState(
        new Date().toISOString().split('T')[0]
    );
    const [modalVisible, setModalVisible] = useState(false);
    const [newEventTitle, setNewEventTitle] = useState('');
    const [markedDates, setMarkedDates] = useState<{ [key: string]: any }>({});

    const [defaultCalendarId, setDefaultCalendarId] = useState<string | null>(null);

    useEffect(() => {
        if (user) {
            loadCalendars();
            loadEvents();
        }
    }, [user]);

    const loadCalendars = async () => {
        if (!user) {
            console.log('loadCalendars: No user');
            return;
        }

        console.log('loadCalendars: Fetching for user', user.id);

        // 1. Try to find a default calendar
        const { data, error } = await supabase
            .from('calendars')
            .select('id')
            .eq('owner_user_id', user.id)
            .eq('is_default', true)
            .maybeSingle(); // Use maybeSingle to handle 0 or 1 results

        console.log('loadCalendars: Query result', { data, error });

        if (data) {
            setDefaultCalendarId(data.id);
        } else {
            console.log('loadCalendars: No calendar found, creating one...');
            // 2. If none, create one
            const { data: newCal, error: createError } = await supabase
                .from('calendars')
                .insert({
                    name: 'My Calendar',
                    owner_user_id: user.id,
                    is_default: true,
                    color: '#4F46E5'
                })
                .select()
                .single();

            console.log('loadCalendars: Create result', { newCal, createError });

            if (newCal) {
                setDefaultCalendarId(newCal.id);
            } else if (createError) {
                console.error('Error creating calendar:', createError);
                alert('Calendar creation failed: ' + createError.message);
            }
        }
    };

    const createEvent = async () => {
        if (!newEventTitle.trim()) {
            alert('Please enter an event title');
            return;
        }
        if (!user) {
            alert('No user logged in');
            return;
        }
        if (!defaultCalendarId) {
            alert('Calendar not ready. Please wait or check console for errors.');
            return;
        }

        // Default to logic: start at 9am on selected date, 1 hour duration
        const start = new Date(selectedDate);
        start.setHours(9, 0, 0);
        const end = new Date(selectedDate);
        end.setHours(10, 0, 0);

        const { error } = await supabase.from('events').insert({
            calendar_id: defaultCalendarId,
            title: newEventTitle.trim(),
            start_at: start.toISOString(),
            end_at: end.toISOString(),
            created_by: user.id,
            is_all_day: false
        });

        if (error) {
            alert('Error creating event: ' + error.message);
        } else {
            setNewEventTitle('');
            setModalVisible(false);
            loadEvents();
        }
    };

    const loadEvents = async () => {
        if (!user) return;

        const { data, error } = await supabase
            .from('events')
            .select('*')
            .eq('created_by', user.id);

        if (error) {
            console.log('Error loading events:', error.message);
            setEvents([]);
        } else if (data) {
            setEvents(data);
            // Mark dates that have events
            const marks: { [key: string]: any } = {};
            data.forEach((event: Event) => {
                const date = new Date(event.start_at).toISOString().split('T')[0];
                marks[date] = { marked: true, dotColor: '#007AFF' };
            });
            setMarkedDates(marks);
        }
    };

    const filteredEvents = events.filter(
        (event) => new Date(event.start_at).toISOString().split('T')[0] === selectedDate
    );

    const handleDayPress = (day: DateData) => {
        setSelectedDate(day.dateString);
    };

    const renderEvent = ({ item }: { item: Event }) => (
        <View style={styles.eventCard}>
            <View style={styles.eventTime}>
                <Text style={styles.eventTimeText}>
                    {new Date(item.start_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                    })}
                </Text>
            </View>
            <View style={styles.eventContent}>
                <Text style={styles.eventTitle}>{item.title}</Text>
                {item.location && (
                    <Text style={styles.eventLocation}>📍 {item.location}</Text>
                )}
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            <Calendar
                current={selectedDate}
                onDayPress={handleDayPress}
                markedDates={{
                    ...markedDates,
                    [selectedDate]: {
                        ...markedDates[selectedDate],
                        selected: true,
                        selectedColor: '#007AFF',
                    },
                }}
                theme={{
                    todayTextColor: '#007AFF',
                    arrowColor: '#007AFF',
                    dotColor: '#007AFF',
                    selectedDayBackgroundColor: '#007AFF',
                }}
            />

            <View style={styles.eventsContainer}>
                <Text style={styles.dateHeader}>
                    {new Date(selectedDate).toLocaleDateString('en-US', {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                    })}
                </Text>

                {filteredEvents.length === 0 ? (
                    <View style={styles.noEvents}>
                        <Text style={styles.noEventsText}>No events for this day</Text>
                    </View>
                ) : (
                    <FlatList
                        data={filteredEvents}
                        renderItem={renderEvent}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={styles.eventsList}
                    />
                )}
            </View>

            <TouchableOpacity
                style={styles.fab}
                onPress={() => setModalVisible(true)}
            >
                <Ionicons name="add" size={30} color="#fff" />
            </TouchableOpacity>

            <Modal
                animationType="slide"
                transparent={true}
                visible={modalVisible}
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.centeredView}>
                    <View style={styles.modalView}>
                        <Text style={styles.modalTitle}>New Event</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Event Title"
                            value={newEventTitle}
                            onChangeText={setNewEventTitle}
                        />
                        <TouchableOpacity
                            style={styles.saveButton}
                            onPress={createEvent}
                        >
                            <Text style={styles.buttonText}>Save</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.cancelButton}
                            onPress={() => setModalVisible(false)}
                        >
                            <Text style={styles.cancelButtonText}>Cancel</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f5f5f5' },
    eventsContainer: { flex: 1, padding: 16 },
    dateHeader: {
        fontSize: 18,
        fontWeight: '600',
        marginBottom: 16,
        color: '#333',
    },
    eventsList: { paddingBottom: 80 },
    eventCard: {
        flexDirection: 'row',
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    eventTime: {
        marginRight: 16,
        justifyContent: 'center',
    },
    eventTimeText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#007AFF',
    },
    eventContent: { flex: 1 },
    eventTitle: { fontSize: 16, fontWeight: '600', marginBottom: 4 },
    eventLocation: { fontSize: 14, color: '#666' },
    noEvents: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    noEventsText: { fontSize: 16, color: '#999' },
    fab: {
        position: 'absolute',
        width: 56,
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
        right: 20,
        bottom: 20,
        backgroundColor: '#007AFF',
        borderRadius: 28,
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
    },
    centeredView: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    modalView: {
        width: '85%',
        backgroundColor: 'white',
        borderRadius: 20,
        padding: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 5,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 20,
        textAlign: 'center',
    },
    input: {
        width: '100%',
        height: 48,
        borderColor: '#ddd',
        borderWidth: 1,
        borderRadius: 8,
        padding: 12,
        marginBottom: 16,
        fontSize: 16,
    },
    saveButton: {
        backgroundColor: '#007AFF',
        borderRadius: 8,
        padding: 14,
        alignItems: 'center',
        marginBottom: 10,
    },
    buttonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
    cancelButton: {
        borderRadius: 8,
        padding: 14,
        alignItems: 'center',
    },
    cancelButtonText: { color: '#007AFF', fontWeight: 'bold', fontSize: 16 },
});
