import { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    TextInput,
    Modal,
    SafeAreaView,
    Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth-context';

type Task = {
    id: string;
    title: string;
    description: string | null;
    status: 'todo' | 'in_progress' | 'done' | 'archived';
    priority: 'low' | 'medium' | 'high';
    due_at: string | null;
    created_at: string;
};

const STATUS_TABS = [
    { key: 'todo', label: 'To Do', color: '#6B7280' },
    { key: 'in_progress', label: 'In Progress', color: '#F59E0B' },
    { key: 'done', label: 'Done', color: '#10B981' },
    { key: 'archived', label: 'Archived', color: '#9CA3AF' },
];

const PRIORITY_COLORS = {
    low: '#10B981',
    medium: '#F59E0B',
    high: '#EF4444',
};

export default function TasksScreen() {
    const { user } = useAuth();
    const [tasks, setTasks] = useState<Task[]>([]);
    const [activeTab, setActiveTab] = useState<string>('todo');
    const [modalVisible, setModalVisible] = useState(false);
    const [newTaskTitle, setNewTaskTitle] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (user) {
            loadTasks();
        }
    }, [user]);

    const loadTasks = async () => {
        if (!user) return;
        setLoading(true);

        const { data, error } = await supabase
            .from('tasks')
            .select('*')
            .eq('created_by', user.id)
            .is('deleted_at', null)
            .order('created_at', { ascending: false });

        if (error) {
            console.log('Error loading tasks:', error.message);
        } else if (data) {
            setTasks(data);
        }
        setLoading(false);
    };

    const createTask = async () => {
        if (!newTaskTitle.trim()) {
            Alert.alert('Validation Check', 'Please enter a task title');
            return;
        }
        if (!user) {
            Alert.alert('Auth Check', 'No user found');
            return;
        }

        console.log('Creating task for user:', user.id);

        const { data, error } = await supabase.from('tasks').insert({
            title: newTaskTitle.trim(),
            status: 'todo',
            priority: 'medium',
            created_by: user.id,
        }).select();

        if (error) {
            console.error('Supabase Error:', error);
            Alert.alert('Creation Failed', error.message);
        } else {
            console.log('Task created:', data);
            setNewTaskTitle('');
            setModalVisible(false);
            loadTasks();
        }
    };

    const updateTaskStatus = async (taskId: string, newStatus: string) => {
        const updates: any = { status: newStatus, updated_at: new Date().toISOString() };
        if (newStatus === 'done') {
            updates.completed_at = new Date().toISOString();
        }

        const { error } = await supabase.from('tasks').update(updates).eq('id', taskId);

        if (error) {
            Alert.alert('Error', error.message);
        } else {
            loadTasks();
        }
    };

    const deleteTask = async (taskId: string) => {
        const { error } = await supabase
            .from('tasks')
            .update({ deleted_at: new Date().toISOString() })
            .eq('id', taskId);

        if (error) {
            Alert.alert('Error', error.message);
        } else {
            loadTasks();
        }
    };

    const filteredTasks = tasks.filter((task) => task.status === activeTab);

    const renderTask = ({ item }: { item: Task }) => (
        <View style={styles.taskCard}>
            <View style={[styles.priorityIndicator, { backgroundColor: PRIORITY_COLORS[item.priority] }]} />
            <View style={styles.taskContent}>
                <Text style={styles.taskTitle}>{item.title}</Text>
                {item.due_at && (
                    <Text style={styles.taskDue}>
                        📅 {new Date(item.due_at).toLocaleDateString()}
                    </Text>
                )}
            </View>
            <View style={styles.taskActions}>
                {activeTab !== 'done' && activeTab !== 'archived' && (
                    <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => {
                            const nextStatus = activeTab === 'todo' ? 'in_progress' : 'done';
                            updateTaskStatus(item.id, nextStatus);
                        }}
                    >
                        <Ionicons name="chevron-forward" size={20} color="#007AFF" />
                    </TouchableOpacity>
                )}
                {activeTab === 'done' && (
                    <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => updateTaskStatus(item.id, 'archived')}
                    >
                        <Ionicons name="archive-outline" size={20} color="#9CA3AF" />
                    </TouchableOpacity>
                )}
                <TouchableOpacity
                    style={styles.actionButton}
                    onPress={() => {
                        Alert.alert('Delete Task', 'Are you sure?', [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Delete', style: 'destructive', onPress: () => deleteTask(item.id) },
                        ]);
                    }}
                >
                    <Ionicons name="trash-outline" size={20} color="#EF4444" />
                </TouchableOpacity>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Tasks</Text>
            </View>

            <View style={styles.tabsContainer}>
                {STATUS_TABS.map((tab) => (
                    <TouchableOpacity
                        key={tab.key}
                        style={[
                            styles.tab,
                            activeTab === tab.key && { borderBottomColor: tab.color, borderBottomWidth: 2 },
                        ]}
                        onPress={() => setActiveTab(tab.key)}
                    >
                        <Text
                            style={[
                                styles.tabText,
                                activeTab === tab.key && { color: tab.color, fontWeight: '600' },
                            ]}
                        >
                            {tab.label}
                        </Text>
                        <View style={[styles.tabBadge, { backgroundColor: tab.color }]}>
                            <Text style={styles.tabBadgeText}>
                                {tasks.filter((t) => t.status === tab.key).length}
                            </Text>
                        </View>
                    </TouchableOpacity>
                ))}
            </View>

            <FlatList
                data={filteredTasks}
                renderItem={renderTask}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.tasksList}
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Ionicons name="checkbox-outline" size={48} color="#ccc" />
                        <Text style={styles.emptyText}>No tasks here</Text>
                    </View>
                }
            />

            <TouchableOpacity style={styles.fab} onPress={() => setModalVisible(true)}>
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
                        <Text style={styles.modalTitle}>New Task</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="What needs to be done?"
                            value={newTaskTitle}
                            onChangeText={setNewTaskTitle}
                            autoFocus
                        />
                        <TouchableOpacity style={styles.saveButton} onPress={createTask}>
                            <Text style={styles.buttonText}>Add Task</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.cancelButton} onPress={() => setModalVisible(false)}>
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
    header: { padding: 16, backgroundColor: '#fff' },
    headerTitle: { fontSize: 28, fontWeight: 'bold' },
    tabsContainer: {
        flexDirection: 'row',
        backgroundColor: '#fff',
        paddingHorizontal: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
    },
    tab: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        gap: 6,
    },
    tabText: { fontSize: 12, color: '#666' },
    tabBadge: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 10,
        minWidth: 20,
        alignItems: 'center',
    },
    tabBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
    tasksList: { padding: 16, paddingBottom: 100 },
    taskCard: {
        flexDirection: 'row',
        backgroundColor: '#fff',
        borderRadius: 12,
        marginBottom: 12,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
    },
    priorityIndicator: { width: 4 },
    taskContent: { flex: 1, padding: 16 },
    taskTitle: { fontSize: 16, fontWeight: '500', marginBottom: 4 },
    taskDue: { fontSize: 12, color: '#666' },
    taskActions: { flexDirection: 'row', alignItems: 'center', paddingRight: 8 },
    actionButton: { padding: 8 },
    emptyContainer: { alignItems: 'center', paddingTop: 60 },
    emptyText: { marginTop: 12, fontSize: 16, color: '#999' },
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
    modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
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
    cancelButton: { borderRadius: 8, padding: 14, alignItems: 'center' },
    cancelButtonText: { color: '#007AFF', fontWeight: 'bold', fontSize: 16 },
});
